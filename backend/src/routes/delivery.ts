import { timingSafeEqual } from 'node:crypto';
import { and, desc, eq, gt, inArray, or } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { assignments, db, deliveryProfiles, groups, memberships, notifications, shipments, type Shipment } from '../db/index.js';
import { requireMember } from '../lib/access.js';
import { requireAuth } from '../lib/auth.js';
import { ApiError, conflict, notFound } from '../lib/errors.js';
import { ids, parse } from '../lib/validate.js';
import { decryptJson, encryptJson } from '../services/delivery/crypto.js';
import { deliveryProvider, type Address } from '../services/delivery/provider.js';
import { notify } from '../services/notify.js';
import { emitToUser } from '../services/realtime.js';
import { myAssignment } from './gifts.js';

const ACTIVE = ['REQUESTED', 'PICKED_UP', 'IN_TRANSIT'] as const;

const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s\-()]{10,20}$/, 'Телефон в формате +7 700 000 00 00'),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().min(5).max(300),
  comment: z.string().trim().max(200).nullable().optional(),
});

const shipmentForReceiver = (s: Shipment) => ({
  trackingCode: s.trackingCode,
  status: s.status,
  parcel: s.parcel,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

const shipmentForGiver = (s: Shipment) => ({
  dropOffCode: s.dropOffCode,
  carrier: deliveryProviderTitle(s.provider),
  status: s.status,
  parcel: s.parcel,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

const shipmentForCourier = (s: Shipment) => ({
  ...shipmentForReceiver(s),
  dropOffCode: s.dropOffCode,
  provider: s.provider,
});

function deliveryProviderTitle(name: string) {
  const p = deliveryProvider();
  return p.name === name ? p.title : name;
}

async function requireRemote(groupId: string, userId: string) {
  const { group } = await requireMember(groupId, userId);
  if (group.mode === 'OFFICE') throw conflict('OFFICE_MODE', 'В офисном формате подарки приносят в одно место — доставка не нужна');
  return group;
}

async function shipmentFor(assignmentId: string) {
  const [s] = await db.select().from(shipments).where(eq(shipments.assignmentId, assignmentId));
  return s ?? null;
}

export async function deliveryRoutes(app: FastifyInstance) {
  await app.register(async (r) => {
    r.addHook('preHandler', requireAuth);

    r.get('/groups/:id/delivery/me', async (req) => {
      const { id } = ids(req.params, 'id');
      await requireRemote(id, req.userId);
      const { group, membership } = await requireMember(id, req.userId);
      const [p] = await db.select().from(deliveryProfiles).where(eq(deliveryProfiles.membershipId, membership.id));
      let incoming = null;
      if (group.status !== 'OPEN') {
        const [a] = await db
          .select({ id: assignments.id })
          .from(assignments)
          .where(and(eq(assignments.groupId, id), eq(assignments.receiverId, req.userId)));
        const s = a ? await shipmentFor(a.id) : null;
        incoming = s ? shipmentForReceiver(s) : null;
      }
      return {
        profile: p ? { city: p.city, ...decryptJson<Omit<Address, 'city'>>(p.secret) } : null,
        incoming,
      };
    });

    r.put('/groups/:id/delivery/me', async (req) => {
      const { id } = ids(req.params, 'id');
      await requireRemote(id, req.userId);
      const { membership } = await requireMember(id, req.userId);
      const body = parse(addressSchema, req.body);
      await assertNoActiveIncoming(id, req.userId);
      const { city, ...secret } = body;
      await db
        .insert(deliveryProfiles)
        .values({ membershipId: membership.id, city, secret: encryptJson(secret) })
        .onConflictDoUpdate({
          target: deliveryProfiles.membershipId,
          set: { city, secret: encryptJson(secret), updatedAt: new Date() },
        });
      return { profile: body };
    });

    r.delete('/groups/:id/delivery/me', async (req, reply) => {
      const { id } = ids(req.params, 'id');
      const { membership } = await requireMember(id, req.userId);
      await assertNoActiveIncoming(id, req.userId);
      await db.delete(deliveryProfiles).where(eq(deliveryProfiles.membershipId, membership.id));
      reply.code(204);
    });

    r.get('/groups/:id/delivery/recipient', async (req) => {
      const { id } = ids(req.params, 'id');
      await requireRemote(id, req.userId);
      const { a } = await myAssignment(id, req.userId, 'giver');
      const p = await receiverProfile(id, a.receiverId);
      const s = await shipmentFor(a.id);
      return {
        available: Boolean(p),
        city: p?.city ?? null,
        carrier: deliveryProvider().title,
        shipment: s ? shipmentForGiver(s) : null,
      };
    });

    r.post('/groups/:id/delivery/recipient/ask', async (req) => {
      const { id } = ids(req.params, 'id');
      await requireRemote(id, req.userId);
      const { group, a } = await myAssignment(id, req.userId, 'giver');
      const [recent] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, a.receiverId),
            eq(notifications.groupId, id),
            eq(notifications.type, 'delivery_requested'),
            gt(notifications.createdAt, new Date(Date.now() - 3600_000)),
          ),
        );
      if (!recent) await notify(a.receiverId, 'delivery_requested', id, { group: group.name });
      return { ok: true };
    });

    r.post('/groups/:id/delivery/recipient/ship', async (req, reply) => {
      const { id } = ids(req.params, 'id');
      const body = parse(z.object({ parcel: z.enum(['S', 'M', 'L']).default('M') }), req.body ?? {});
      await requireRemote(id, req.userId);
      const { group, a } = await myAssignment(id, req.userId, 'giver');
      const p = await receiverProfile(id, a.receiverId);
      if (!p) throw conflict('NO_ADDRESS', 'Получатель ещё не указал адрес доставки — попросите его');
      const existing = await shipmentFor(a.id);
      if (existing && existing.status !== 'CANCELLED') throw conflict('ALREADY_SHIPPED', 'Подарок уже отправлен');

      const to: Address = { city: p.city, ...decryptJson<Omit<Address, 'city'>>(p.secret) };
      const provider = deliveryProvider();
      const { trackingCode, dropOffCode } = await provider.createShipment({ to, parcel: body.parcel, reference: a.id });

      const [s] = await db.transaction(async (tx) => {
        if (existing) await tx.delete(shipments).where(eq(shipments.id, existing.id));
        await tx
          .update(assignments)
          .set({ purchasedAt: a.purchasedAt ?? new Date() })
          .where(eq(assignments.id, a.id));
        return tx
          .insert(shipments)
          .values({
            assignmentId: a.id,
            trackingCode,
            dropOffCode,
            provider: provider.name,
            parcel: body.parcel,
            fromSecret: null,
            toSecret: encryptJson(to),
          })
          .returning();
      });
      await notify(a.receiverId, 'shipment_sent', id, { group: group.name, code: trackingCode });
      emitToUser(group.organizerId, 'group:updated', { groupId: id });
      reply.code(201);
      return shipmentForGiver(s);
    });

    r.post('/groups/:id/delivery/recipient/cancel', async (req) => {
      const { id } = ids(req.params, 'id');
      const { group, a } = await myAssignment(id, req.userId, 'giver');
      const s = await shipmentFor(a.id);
      if (!s || s.status !== 'REQUESTED') throw conflict('CANNOT_CANCEL', 'Отменить можно только до того, как курьер забрал посылку');
      const [upd] = await db
        .update(shipments)
        .set({ status: 'CANCELLED', fromSecret: null, toSecret: null, updatedAt: new Date() })
        .where(eq(shipments.id, s.id))
        .returning();
      await notify(a.receiverId, 'shipment_cancelled', id, { group: group.name, code: s.trackingCode });
      return shipmentForGiver(upd);
    });
  });

  await app.register(async (r) => {
    r.addHook('preHandler', requireCourier);

    r.get('/courier/shipments', async () => {
      const list = await db.select().from(shipments).orderBy(desc(shipments.updatedAt)).limit(200);
      return list.map((s) => ({
        ...shipmentForCourier(s),
        to: s.toSecret ? decryptJson<Address>(s.toSecret) : null,
      }));
    });

    r.post('/courier/shipments/:code/status', async (req) => {
      const { code } = req.params as { code: string };
      const { status } = parse(z.object({ status: z.enum(['PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED']) }), req.body);
      const [s] = await db
        .select()
        .from(shipments)
        .where(or(eq(shipments.trackingCode, code), eq(shipments.dropOffCode, code)));
      if (!s) throw notFound('Отправление не найдено');
      const order = ['REQUESTED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED'];
      const canMove =
        (ACTIVE as readonly string[]).includes(s.status) &&
        (status === 'CANCELLED' || order.indexOf(status) > order.indexOf(s.status));
      if (!canMove) throw conflict('BAD_TRANSITION', `Нельзя перевести из ${s.status} в ${status}`);

      const done = status === 'DELIVERED' || status === 'CANCELLED';
      const [upd] = await db
        .update(shipments)
        .set({ status, updatedAt: new Date(), ...(done ? { fromSecret: null, toSecret: null } : {}) })
        .where(eq(shipments.id, s.id))
        .returning();

      const [a] = await db.select().from(assignments).where(eq(assignments.id, s.assignmentId));
      const [g] = await db.select().from(groups).where(eq(groups.id, a.groupId));
      const forReceiver = { group: g.name, code: s.trackingCode };
      const forGiver = { group: g.name, code: s.dropOffCode ?? '' };
      if (status === 'DELIVERED') {
        await notify(a.receiverId, 'shipment_delivered', g.id, forReceiver);
        await notify(a.giverId, 'shipment_delivered_giver', g.id, forGiver);
      } else if (status === 'CANCELLED') {
        await notify(a.receiverId, 'shipment_cancelled', g.id, forReceiver);
        await notify(a.giverId, 'shipment_cancelled', g.id, forGiver);
      } else if (status === 'PICKED_UP') {
        await notify(a.receiverId, 'shipment_accepted', g.id, forReceiver);
        emitToUser(a.giverId, 'group:updated', { groupId: g.id });
      } else {
        for (const uid of [a.receiverId, a.giverId]) emitToUser(uid, 'group:updated', { groupId: g.id });
      }
      return shipmentForCourier(upd);
    });
  });
}

async function receiverProfile(groupId: string, receiverId: string) {
  const [p] = await db
    .select({ city: deliveryProfiles.city, secret: deliveryProfiles.secret })
    .from(deliveryProfiles)
    .innerJoin(memberships, eq(memberships.id, deliveryProfiles.membershipId))
    .where(and(eq(memberships.groupId, groupId), eq(memberships.userId, receiverId)));
  return p ?? null;
}

async function assertNoActiveIncoming(groupId: string, userId: string) {
  const [active] = await db
    .select({ id: shipments.id })
    .from(shipments)
    .innerJoin(assignments, eq(assignments.id, shipments.assignmentId))
    .where(and(eq(assignments.groupId, groupId), eq(assignments.receiverId, userId), inArray(shipments.status, [...ACTIVE])));
  if (active) throw conflict('SHIPMENT_ACTIVE', 'Посылка уже в пути — адрес изменить нельзя');
}

async function requireCourier(req: FastifyRequest) {
  const expected = config.COURIER_TOKEN;
  if (!expected) throw notFound();
  const got = String(req.headers['x-courier-token'] ?? '');
  const ok = got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
  if (!ok) throw new ApiError(401, 'UNAUTHORIZED', 'Неверный токен курьера');
}
