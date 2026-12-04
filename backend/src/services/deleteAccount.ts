import { and, asc, eq, inArray, ne, or } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { assignments, db, deliveryProfiles, exclusions, groups, memberships, notifications, shipments, users, wishlistItems, type Tx } from '../db/index.js';
import { disconnectUser } from './realtime.js';

export const DELETED_NAME = 'Удалённый участник';

async function transferOrganizer(tx: Tx, groupId: string, fromUserId: string): Promise<boolean> {
  const [next] = await tx
    .select({ userId: memberships.userId })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.groupId, groupId), ne(memberships.userId, fromUserId)))
    .orderBy(asc(memberships.joinedAt))
    .limit(1);
  if (!next) return false;
  await tx.update(groups).set({ organizerId: next.userId }).where(eq(groups.id, groupId));
  await tx
    .update(memberships)
    .set({ role: 'ORGANIZER' })
    .where(and(eq(memberships.groupId, groupId), eq(memberships.userId, next.userId)));
  return true;
}

export async function deleteAccount(userId: string): Promise<{ mode: 'deleted' | 'anonymized' }> {
  const result = await db.transaction(async (tx) => {
    const mine = await tx
      .select({ membershipId: memberships.id, groupId: groups.id, status: groups.status, organizerId: groups.organizerId })
      .from(memberships)
      .innerJoin(groups, eq(groups.id, memberships.groupId))
      .where(eq(memberships.userId, userId));

    let keepRow = false;
    for (const m of mine) {
      const isOrganizer = m.organizerId === userId;
      if (m.status === 'OPEN') {
        if (isOrganizer && !(await transferOrganizer(tx, m.groupId, userId))) {
          await tx.delete(groups).where(eq(groups.id, m.groupId));
          continue;
        }
        await tx
          .delete(exclusions)
          .where(and(eq(exclusions.groupId, m.groupId), or(eq(exclusions.userAId, userId), eq(exclusions.userBId, userId))));
        await tx.delete(memberships).where(eq(memberships.id, m.membershipId));
      } else {
        keepRow = true;
        if (isOrganizer) await transferOrganizer(tx, m.groupId, userId);
        await tx.delete(wishlistItems).where(eq(wishlistItems.membershipId, m.membershipId));
        await tx.update(memberships).set({ dontGift: null, sizes: null }).where(eq(memberships.id, m.membershipId));
      }
    }

    await tx.delete(notifications).where(eq(notifications.userId, userId));

    const mids = mine.map((m) => m.membershipId);
    if (mids.length) await tx.delete(deliveryProfiles).where(inArray(deliveryProfiles.membershipId, mids));
    const myPairs = await tx
      .select({ id: assignments.id })
      .from(assignments)
      .where(or(eq(assignments.giverId, userId), eq(assignments.receiverId, userId)));
    if (myPairs.length) {
      await tx
        .update(shipments)
        .set({ status: 'CANCELLED', fromSecret: null, toSecret: null, updatedAt: new Date() })
        .where(and(inArray(shipments.assignmentId, myPairs.map((p) => p.id)), inArray(shipments.status, ['REQUESTED', 'PICKED_UP', 'IN_TRANSIT'])));
    }

    if (!keepRow) {
      await tx.delete(users).where(eq(users.id, userId));
      return { mode: 'deleted' as const };
    }

    const drawnGroupIds = mine.filter((m) => m.status !== 'OPEN').map((m) => m.groupId);
    await tx
      .update(assignments)
      .set({ thanksText: null, thanksPhoto: null, thanksThumb: null, thankedAt: null })
      .where(and(eq(assignments.receiverId, userId), inArray(assignments.groupId, drawnGroupIds)));

    await tx
      .update(users)
      .set({
        email: `deleted-${userId}@deleted.invalid`,
        name: DELETED_NAME,
        avatarUrl: null,
        passwordHash: `!deleted!${randomBytes(16).toString('hex')}`,
        telegramChatId: null,
        telegramLinkCode: null,
        deletedAt: new Date(),
      })
      .where(eq(users.id, userId));
    return { mode: 'anonymized' as const };
  });

  disconnectUser(userId);
  return result;
}
