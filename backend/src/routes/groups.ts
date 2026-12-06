import { randomInt } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  assignments,
  db,
  deliveryProfiles,
  exclusions,
  groups,
  memberships,
  messages,
  users,
  wishlistItems,
} from '../db/index.js';
import { requireMember, requireOrganizer } from '../lib/access.js';
import { requireAuth } from '../lib/auth.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { groupSummary, publicUser } from '../lib/serializers.js';
import { ids, parse, uuidSchema } from '../lib/validate.js';
import { officePickupCodes } from '../services/cron.js';
import { runDraw } from '../services/draw/service.js';
import { notifyMany } from '../services/notify.js';
import { emitToUsers } from '../services/realtime.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

async function newInviteCode() {
  for (;;) {
    const code = randomCode();
    const [taken] = await db.select({ id: groups.id }).from(groups).where(eq(groups.inviteCode, code));
    if (!taken) return code;
  }
}

const groupBase = z.object({
  name: z.string().trim().min(1).max(80),
  budget: z.number().int().min(0).max(100_000_000),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  drawAt: z.coerce.date(),
  exchangeAt: z.coerce.date(),
  mode: z.enum(['OFFICE', 'REMOTE']).optional(),
  place: z.string().trim().max(160).nullable().optional(),
});
const DATES_MSG = 'Дата жеребьёвки должна быть не позже даты вручения';
const createSchema = groupBase.refine((g) => g.drawAt <= g.exchangeAt, {
  message: DATES_MSG,
  path: ['drawAt'],
});
const patchSchema = groupBase.partial();
const exclusionSchema = z.object({ userAId: uuidSchema, userBId: uuidSchema });

const resetDrawError = (groupId: string) =>
  db.update(groups).set({ lastDrawError: null }).where(eq(groups.id, groupId));

async function memberIds(groupId: string) {
  const ms = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(eq(memberships.groupId, groupId));
  return ms.map((m) => m.userId);
}

export async function groupRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.post('/groups', async (req, reply) => {
    const body = parse(createSchema, req.body);
    const inviteCode = await newInviteCode();
    const group = await db.transaction(async (tx) => {
      const [g] = await tx
        .insert(groups)
        .values({ ...body, inviteCode, organizerId: req.userId })
        .returning();
      await tx.insert(memberships).values({ groupId: g.id, userId: req.userId, role: 'ORGANIZER' });
      return g;
    });
    reply.code(201);
    return { ...groupSummary(group, 'ORGANIZER', 1), inviteCode };
  });

  app.get('/groups', async (req) => {
    const mine = await db
      .select({ group: groups, role: memberships.role })
      .from(memberships)
      .innerJoin(groups, eq(groups.id, memberships.groupId))
      .where(eq(memberships.userId, req.userId))
      .orderBy(desc(memberships.joinedAt));
    if (mine.length === 0) return [];
    const counts = await db
      .select({ groupId: memberships.groupId, n: count() })
      .from(memberships)
      .where(inArray(memberships.groupId, mine.map((m) => m.group.id)))
      .groupBy(memberships.groupId);
    const byGroup = new Map(counts.map((c) => [c.groupId, c.n]));
    return mine.map((m) => groupSummary(m.group, m.role, byGroup.get(m.group.id) ?? 0));
  });

  app.get('/groups/:id', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group, membership } = await requireMember(id, req.userId);
    const isOrganizer = group.organizerId === req.userId;

    const members = await db
      .select({ user: users, membership: memberships })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.groupId, id))
      .orderBy(asc(memberships.joinedAt));
    const itemCounts = await db
      .select({ membershipId: wishlistItems.membershipId, n: count() })
      .from(wishlistItems)
      .where(inArray(wishlistItems.membershipId, members.map((m) => m.membership.id)))
      .groupBy(wishlistItems.membershipId);
    const itemsBy = new Map(itemCounts.map((c) => [c.membershipId, c.n]));

    let progress: { total: number; purchased: number; received: number } | null = null;
    if (isOrganizer && group.status !== 'OPEN') {
      [progress] = await db
        .select({
          total: count(),
          purchased: count(assignments.purchasedAt),
          received: count(assignments.receivedAt),
        })
        .from(assignments)
        .where(eq(assignments.groupId, id));
    }

    let chatUnread = null;
    if (group.status !== 'OPEN') {
      const unread = async (iAmGiver: boolean) => {
        const [r] = await db
          .select({ n: count() })
          .from(messages)
          .innerJoin(assignments, eq(assignments.id, messages.assignmentId))
          .where(
            and(
              eq(assignments.groupId, id),
              eq(iAmGiver ? assignments.giverId : assignments.receiverId, req.userId),
              eq(messages.fromGiver, !iAmGiver),
              isNull(messages.readAt),
            ),
          );
        return r.n;
      };
      chatUnread = { recipient: await unread(true), santa: await unread(false) };
    }

    const hideWishlistFlags = group.mode === 'OFFICE' && group.status !== 'OPEN';
    const organizer = members.find((m) => m.user.id === group.organizerId)!.user;
    return {
      ...groupSummary(group, membership.role, members.length),
      inviteCode: group.inviteCode,
      organizer: publicUser(organizer),
      members: members.map((m) => ({
        ...publicUser(m.user),
        role: m.membership.role,
        hasWishlist: hideWishlistFlags ? null : (itemsBy.get(m.membership.id) ?? 0) > 0 || Boolean(m.membership.dontGift),
      })),
      progress,
      chatUnread,
      lastDrawError: isOrganizer ? group.lastDrawError : null,
      canReveal: isOrganizer && group.status === 'DRAWN' && new Date() >= group.exchangeAt,
      canExchangeNow: isOrganizer && group.status === 'DRAWN' && new Date() < group.exchangeAt,
    };
  });

  app.patch('/groups/:id', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireOrganizer(id, req.userId);
    const body = parse(patchSchema, req.body);
    if (group.status !== 'OPEN' && body.drawAt) {
      throw conflict('ALREADY_DRAWN', 'Дату жеребьёвки нельзя менять после жеребьёвки');
    }
    if (group.status !== 'OPEN' && body.mode && body.mode !== group.mode) {
      throw conflict('ALREADY_DRAWN', 'Формат обмена нельзя менять после жеребьёвки');
    }
    if (group.status === 'OPEN' && (body.drawAt ?? group.drawAt) > (body.exchangeAt ?? group.exchangeAt)) {
      throw badRequest('VALIDATION_ERROR', DATES_MSG, { drawAt: [DATES_MSG] });
    }
    const [updated] = await db
      .update(groups)
      .set({ ...body, lastDrawError: null, ...(body.exchangeAt ? { reminderSentAt: null } : {}) })
      .where(eq(groups.id, id))
      .returning();
    const memberList = await memberIds(id);
    emitToUsers(memberList, 'group:updated', { groupId: id });
    return groupSummary(updated, 'ORGANIZER', memberList.length);
  });

  app.delete('/groups/:id', async (req, reply) => {
    const { id } = ids(req.params, 'id');
    await requireOrganizer(id, req.userId);
    const memberList = await memberIds(id);
    await db.delete(groups).where(eq(groups.id, id));
    emitToUsers(memberList, 'group:updated', { groupId: id });
    reply.code(204);
  });

  async function groupByCode(code: string) {
    const [g] = await db
      .select()
      .from(groups)
      .where(eq(groups.inviteCode, String(code).toUpperCase()));
    if (!g) throw notFound('Приглашение не найдено');
    return g;
  }

  app.get('/invites/:code', async (req) => {
    const group = await groupByCode((req.params as { code: string }).code);
    const [organizer] = await db.select().from(users).where(eq(users.id, group.organizerId));
    const memberList = await memberIds(group.id);
    return {
      groupId: group.id,
      name: group.name,
      budget: group.budget,
      currency: group.currency,
      drawAt: group.drawAt,
      exchangeAt: group.exchangeAt,
      status: group.status,
      organizer: publicUser(organizer),
      membersCount: memberList.length,
      alreadyMember: memberList.includes(req.userId),
    };
  });

  app.post('/invites/:code/join', async (req) => {
    const group = await groupByCode((req.params as { code: string }).code);
    if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'Жеребьёвка уже прошла, вступить нельзя');
    const inserted = await db
      .insert(memberships)
      .values({ groupId: group.id, userId: req.userId })
      .onConflictDoNothing()
      .returning({ id: memberships.id });
    await resetDrawError(group.id);
    const memberList = await memberIds(group.id);
    emitToUsers(memberList, 'group:updated', { groupId: group.id });
    const position = inserted.length
      ? (
          await db
            .select({ n: count() })
            .from(memberships)
            .where(
              and(
                eq(memberships.groupId, group.id),
                lte(memberships.joinedAt, sql`(select m.joined_at from memberships m where m.id = ${inserted[0].id})`),
              ),
            )
        )[0].n
      : 0;
    const worthNotifying = position <= 10 || position % 10 === 0;
    if (inserted.length && group.organizerId !== req.userId && worthNotifying) {
      const [joiner] = await db.select({ name: users.name }).from(users).where(eq(users.id, req.userId));
      await notifyMany([group.organizerId], 'member_joined', group.id, {
        group: group.name,
        name: joiner?.name ?? '',
        count: position,
      });
    }
    return { groupId: group.id };
  });

  app.post('/groups/:id/invite-code', async (req) => {
    const { id } = ids(req.params, 'id');
    await requireOrganizer(id, req.userId);
    const inviteCode = await newInviteCode();
    await db.update(groups).set({ inviteCode }).where(eq(groups.id, id));
    return { inviteCode };
  });

  async function removeMember(groupId: string, userId: string) {
    const memberList = await memberIds(groupId);
    await db.transaction(async (tx) => {
      await tx
        .delete(exclusions)
        .where(
          and(
            eq(exclusions.groupId, groupId),
            or(eq(exclusions.userAId, userId), eq(exclusions.userBId, userId)),
          ),
        );
      await tx
        .delete(memberships)
        .where(and(eq(memberships.groupId, groupId), eq(memberships.userId, userId)));
      await tx.update(groups).set({ lastDrawError: null }).where(eq(groups.id, groupId));
    });
    emitToUsers(memberList, 'group:updated', { groupId });
  }

  app.post('/groups/:id/leave', async (req, reply) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireMember(id, req.userId);
    if (group.organizerId === req.userId) {
      throw badRequest('ORGANIZER_CANNOT_LEAVE', 'Организатор не может выйти — можно удалить группу');
    }
    if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'После жеребьёвки выйти нельзя');
    await removeMember(id, req.userId);
    reply.code(204);
  });

  app.delete('/groups/:id/members/:userId', async (req, reply) => {
    const { id, userId } = ids(req.params, 'id', 'userId');
    const { group } = await requireOrganizer(id, req.userId);
    if (userId === req.userId) throw badRequest('ORGANIZER_CANNOT_LEAVE', 'Нельзя удалить себя');
    if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'После жеребьёвки удалять нельзя');
    await removeMember(id, userId);
    reply.code(204);
  });

  app.get('/groups/:id/exclusions', async (req) => {
    const { id } = ids(req.params, 'id');
    await requireOrganizer(id, req.userId);
    const list = await db.select().from(exclusions).where(eq(exclusions.groupId, id));
    if (list.length === 0) return [];
    const people = await db
      .select()
      .from(users)
      .where(inArray(users.id, list.flatMap((e) => [e.userAId, e.userBId])));
    const byId = new Map(people.map((u) => [u.id, publicUser(u)]));
    return list.map((e) => ({ id: e.id, userA: byId.get(e.userAId), userB: byId.get(e.userBId) }));
  });

  app.post('/groups/:id/exclusions', async (req, reply) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireOrganizer(id, req.userId);
    if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'Жеребьёвка уже прошла');
    const body = parse(exclusionSchema, req.body);
    if (body.userAId === body.userBId) throw badRequest('SAME_USER', 'Выберите двух разных участников');
    const both = await db
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.groupId, id), inArray(memberships.userId, [body.userAId, body.userBId])));
    if (both.length !== 2) throw badRequest('NOT_MEMBERS', 'Оба человека должны быть участниками группы');
    const [userAId, userBId] = [body.userAId, body.userBId].sort();
    await db.insert(exclusions).values({ groupId: id, userAId, userBId }).onConflictDoNothing();
    const [ex] = await db
      .select({ id: exclusions.id })
      .from(exclusions)
      .where(and(eq(exclusions.groupId, id), eq(exclusions.userAId, userAId), eq(exclusions.userBId, userBId)));
    await resetDrawError(id);
    reply.code(201);
    return { id: ex.id };
  });

  app.delete('/groups/:id/exclusions/:exclusionId', async (req, reply) => {
    const { id, exclusionId } = ids(req.params, 'id', 'exclusionId');
    const { group } = await requireOrganizer(id, req.userId);
    if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'Жеребьёвка уже прошла');
    await db.delete(exclusions).where(and(eq(exclusions.id, exclusionId), eq(exclusions.groupId, id)));
    await resetDrawError(id);
    reply.code(204);
  });

  app.post('/groups/:id/draw/check', async (req) => {
    const { id } = ids(req.params, 'id');
    await requireOrganizer(id, req.userId);
    return runDraw(id, { dryRun: true });
  });

  app.post('/groups/:id/draw', async (req) => {
    const { id } = ids(req.params, 'id');
    await requireOrganizer(id, req.userId);
    return runDraw(id);
  });

  app.post('/groups/:id/exchange-now', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireOrganizer(id, req.userId);
    if (group.status === 'OPEN') throw conflict('NOT_DRAWN', 'Сначала проведите жеребьёвку');
    if (group.status !== 'DRAWN') throw conflict('ALREADY_REVEALED', 'Пары уже раскрыты');
    const now = new Date();
    if (now < group.exchangeAt) {
      await db
        .update(groups)
        .set({ exchangeAt: now, ...(group.drawAt > now ? { drawAt: now } : {}) })
        .where(eq(groups.id, id));
    }
    await officePickupCodes();
    emitToUsers(await memberIds(id), 'group:updated', { groupId: id });
    return { ok: true, exchangeAt: now < group.exchangeAt ? now : group.exchangeAt };
  });

  app.post('/groups/:id/reveal', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireOrganizer(id, req.userId);
    if (group.status !== 'DRAWN') throw conflict('WRONG_STATUS', 'Раскрыть можно только после жеребьёвки');
    if (new Date() < group.exchangeAt) {
      throw conflict('TOO_EARLY', 'Раскрыть пары можно только в день вручения или позже');
    }
    await db.update(groups).set({ status: 'REVEALED' }).where(eq(groups.id, id));
    const mids = (await db.select({ id: memberships.id }).from(memberships).where(eq(memberships.groupId, id))).map((m) => m.id);
    if (mids.length) await db.delete(deliveryProfiles).where(inArray(deliveryProfiles.membershipId, mids));
    const memberList = await memberIds(id);
    emitToUsers(memberList, 'group:updated', { groupId: id });
    await notifyMany(memberList, 'revealed', id, { group: group.name });
    return { ok: true };
  });

  app.get('/groups/:id/reveal', async (req) => {
    const { id } = ids(req.params, 'id');
    const { group } = await requireMember(id, req.userId);
    if (group.status !== 'REVEALED') throw conflict('NOT_REVEALED', 'Пары ещё не раскрыты');
    const list = await db.select().from(assignments).where(eq(assignments.groupId, id));
    const people = await db
      .select()
      .from(users)
      .where(inArray(users.id, list.map((a) => a.giverId)));
    const byId = new Map(people.map((u) => [u.id, publicUser(u)]));
    return list.map((a) => ({
      giver: byId.get(a.giverId),
      receiver: byId.get(a.receiverId),
      purchased: Boolean(a.purchasedAt),
      received: Boolean(a.receivedAt),
      thanks: a.thankedAt ? { text: a.thanksText, thumb: a.thanksThumb, hasPhoto: Boolean(a.thanksPhoto) } : null,
    }));
  });

  app.get('/groups/:id/reveal/:giverId/photo', async (req) => {
    const { id, giverId } = ids(req.params, 'id', 'giverId');
    const { group } = await requireMember(id, req.userId);
    if (group.status !== 'REVEALED') throw conflict('NOT_REVEALED', 'Пары ещё не раскрыты');
    const [a] = await db
      .select({ photo: assignments.thanksPhoto })
      .from(assignments)
      .where(and(eq(assignments.groupId, id), eq(assignments.giverId, giverId)));
    if (!a?.photo) throw notFound('Фото нет');
    return { photo: a.photo };
  });
}
