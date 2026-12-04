import { and, count, desc, eq, isNotNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assignments, db, memberships, messages, users, wishlistItems } from '../db/index.js';
import { requireMember } from '../lib/access.js';
import { requireAuth } from '../lib/auth.js';
import { conflict } from '../lib/errors.js';
import { giftPhotoSchema, giftThumbSchema } from '../lib/images.js';
import { publicUser, thanks } from '../lib/serializers.js';
import { ids, parse } from '../lib/validate.js';
import { suggestGifts } from '../services/ai/giftIdeas.js';
import { notify } from '../services/notify.js';
import { emitToUser } from '../services/realtime.js';
import { loadWishlist } from './wishlist.js';

const notDrawn = () => conflict('NOT_DRAWN', 'Жеребьёвка ещё не проводилась');

export async function myAssignment(groupId: string, userId: string, side: 'giver' | 'receiver') {
  const { group } = await requireMember(groupId, userId);
  if (group.status === 'OPEN') throw notDrawn();
  const [a] = await db
    .select()
    .from(assignments)
    .where(
      and(
        eq(assignments.groupId, groupId),
        eq(side === 'giver' ? assignments.giverId : assignments.receiverId, userId),
      ),
    );
  if (!a) throw notDrawn();
  return { group, a };
}

export async function giftRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/groups/:id/recipient', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group, a } = await myAssignment(id, req.userId, 'giver');
    const office = group.mode === 'OFFICE';
    const [receiver] = office ? [null] : await db.select().from(users).where(eq(users.id, a.receiverId));
    const [m] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.groupId, id), eq(memberships.userId, a.receiverId)));
    return {
      mode: group.mode,
      receiver: receiver ? publicUser(receiver) : null,
      pickupCode: office ? a.pickupCode : null,
      place: office ? group.place : null,
      wishlist: m ? await loadWishlist(m.id) : { items: [], dontGift: null, sizes: null },
      purchased: Boolean(a.purchasedAt),
      received: Boolean(a.receivedAt),
      thanks: thanks(a),
    };
  });

  app.put('/groups/:id/recipient/purchased', async (req) => {
    const { id } = ids(req.params, 'id');
    const { purchased } = parse(z.object({ purchased: z.boolean() }), req.body);
    const { group, a } = await myAssignment(id, req.userId, 'giver');
    await db
      .update(assignments)
      .set({ purchasedAt: purchased ? new Date() : null })
      .where(eq(assignments.id, a.id));
    emitToUser(group.organizerId, 'group:updated', { groupId: id });
    return { purchased };
  });

  app.post(
    '/groups/:id/recipient/gift-ideas',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req) => {
      const { id } = ids(req.params, 'id');
      const body = parse(
        z.object({
          hint: z.string().trim().max(500).optional(),
          useChat: z.boolean().default(true),
        }),
        req.body ?? {},
      );
      const { group, a } = await myAssignment(id, req.userId, 'giver');
      const [[me], [m]] = await Promise.all([
        db.select({ locale: users.locale }).from(users).where(eq(users.id, req.userId)),
        db
          .select()
          .from(memberships)
          .where(and(eq(memberships.groupId, id), eq(memberships.userId, a.receiverId))),
      ]);
      const items = m
        ? await db.select().from(wishlistItems).where(eq(wishlistItems.membershipId, m.id))
        : [];
      const chat = body.useChat
        ? (
            await db
              .select({ text: messages.text })
              .from(messages)
              .where(and(eq(messages.assignmentId, a.id), eq(messages.fromGiver, false)))
              .orderBy(desc(messages.createdAt))
              .limit(15)
          ).map((x) => x.text)
        : [];

      return suggestGifts(
        {
          budget: group.budget,
          currency: group.currency,
          locale: me?.locale ?? 'ru',
          wishlist: items.map((i) => ({ title: i.title, comment: i.comment })),
          dontGift: m?.dontGift ?? null,
          sizes: m?.sizes ?? null,
          hint: [body.hint, m?.interests ? `Увлечения: ${m.interests}` : null].filter(Boolean).join('. ') || null,
          chat,
        },
        (msg) => req.log.warn(msg),
      );
    },
  );

  app.get('/groups/:id/my-gift', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group, a } = await myAssignment(id, req.userId, 'receiver');
    const codeOpen = group.mode === 'OFFICE' && (Boolean(group.codesSentAt) || new Date() >= group.exchangeAt);
    return {
      purchased: Boolean(a.purchasedAt),
      received: Boolean(a.receivedAt),
      thanks: thanks(a),
      mode: group.mode,
      pickupCode: codeOpen ? a.pickupCode : null,
      place: group.mode === 'OFFICE' ? group.place : null,
    };
  });

  app.put('/groups/:id/my-gift/thanks', async (req) => {
    const { id } = ids(req.params, 'id');
    const body = parse(
      z.object({
        text: z.string().trim().min(1).max(500),
        photo: giftPhotoSchema.nullable().optional(),
        thumb: giftThumbSchema.nullable().optional(),
      }),
      req.body,
    );
    const { group, a } = await myAssignment(id, req.userId, 'receiver');
    const first = !a.thankedAt;
    const [updated] = await db
      .update(assignments)
      .set({
        thanksText: body.text,
        ...(body.photo !== undefined ? { thanksPhoto: body.photo, thanksThumb: body.photo ? (body.thumb ?? null) : null } : {}),
        thankedAt: new Date(),
        receivedAt: a.receivedAt ?? new Date(),
      })
      .where(eq(assignments.id, a.id))
      .returning();
    if (first) await notify(a.giverId, 'thanks_received', id, { group: group.name });
    emitToUser(a.giverId, 'group:updated', { groupId: id });
    emitToUser(group.organizerId, 'group:updated', { groupId: id });
    return { purchased: Boolean(updated.purchasedAt), received: true, thanks: thanks(updated) };
  });

  app.put('/groups/:id/my-gift/received', async (req) => {
    const { id } = ids(req.params, 'id');
    const { received } = parse(z.object({ received: z.boolean() }), req.body);
    const { group, a } = await myAssignment(id, req.userId, 'receiver');
    await db
      .update(assignments)
      .set({ receivedAt: received ? new Date() : null })
      .where(eq(assignments.id, a.id));
    if (received) {
      const [[total], [got]] = await Promise.all([
        db.select({ n: count() }).from(assignments).where(eq(assignments.groupId, id)),
        db
          .select({ n: count() })
          .from(assignments)
          .where(and(eq(assignments.groupId, id), isNotNull(assignments.receivedAt))),
      ]);
      await notify(group.organizerId, 'progress', id, { group: group.name, received: got.n, total: total.n });
    }
    emitToUser(group.organizerId, 'group:updated', { groupId: id });
    return { received };
  });
}
