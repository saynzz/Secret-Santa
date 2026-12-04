import { and, eq } from 'drizzle-orm';
import { db, groups, memberships } from '../db/index.js';
import { forbidden, notFound } from './errors.js';

export async function requireMember(groupId: string, userId: string) {
  const [row] = await db
    .select({ group: groups, membership: memberships })
    .from(memberships)
    .innerJoin(groups, eq(groups.id, memberships.groupId))
    .where(and(eq(memberships.groupId, groupId), eq(memberships.userId, userId)));
  if (!row) throw notFound('Группа не найдена');
  return row;
}

export async function requireOrganizer(groupId: string, userId: string) {
  const ctx = await requireMember(groupId, userId);
  if (ctx.group.organizerId !== userId) throw forbidden('Только организатор может это сделать');
  return ctx;
}
