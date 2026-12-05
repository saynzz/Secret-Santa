import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import cron from 'node-cron';
import { config } from '../config.js';
import { assignments, db, groups, memberships, users } from '../db/index.js';
import { emitToUsers } from './realtime.js';
import { ApiError } from '../lib/errors.js';
import { explain, runDraw } from './draw/service.js';
import { notify, notifyMany } from './notify.js';

const DAY = 24 * 60 * 60 * 1000;

export async function autoDraws() {
  const due = await db
    .select()
    .from(groups)
    .where(and(eq(groups.status, 'OPEN'), lte(groups.drawAt, new Date()), isNull(groups.lastDrawError)));
  for (const g of due) {
    try {
      await runDraw(g.id);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ALREADY_DRAWN') continue;
      const [org] = await db.select({ locale: users.locale }).from(users).where(eq(users.id, g.organizerId));
      const locale = org?.locale ?? 'ru';
      const d = e instanceof ApiError ? (e.details as { blockedGivers?: { name: string }[]; availableReceivers?: { name: string }[] } | undefined) : undefined;
      const reason =
        e instanceof ApiError && (e.code === 'DRAW_TOO_FEW' || e.code === 'DRAW_IMPOSSIBLE')
          ? explain(e.code === 'DRAW_TOO_FEW' ? 'TOO_FEW_PARTICIPANTS' : 'NO_MATCHING', d?.blockedGivers ?? [], d?.availableReceivers ?? [], locale)
          : e instanceof ApiError
            ? e.message
            : { ru: 'внутренняя ошибка', kk: 'ішкі қате', en: 'internal error' }[locale as 'ru' | 'kk' | 'en'] ?? 'внутренняя ошибка';
      await db.update(groups).set({ lastDrawError: reason }).where(eq(groups.id, g.id));
      await notify(g.organizerId, 'draw_failed', g.id, { group: g.name, reason });
    }
  }
}

export async function exchangeReminders() {
  const now = new Date();
  const until = new Date(now.getTime() + config.REMINDER_DAYS_BEFORE * DAY);
  const due = await db
    .select()
    .from(groups)
    .where(
      and(
        eq(groups.status, 'DRAWN'),
        isNull(groups.reminderSentAt),
        gt(groups.exchangeAt, now),
        lte(groups.exchangeAt, until),
      ),
    );
  for (const g of due) {
    const days = Math.max(1, Math.ceil((g.exchangeAt.getTime() - now.getTime()) / DAY));
    await db.update(groups).set({ reminderSentAt: now }).where(eq(groups.id, g.id));
    const ms = await db
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(eq(memberships.groupId, g.id));
    await notifyMany(
      ms.map((m) => m.userId),
      'exchange_soon',
      g.id,
      { group: g.name, days },
    );
  }
}

export async function officePickupCodes() {
  const now = new Date();
  const due = await db
    .select()
    .from(groups)
    .where(and(eq(groups.mode, 'OFFICE'), eq(groups.status, 'DRAWN'), isNull(groups.codesSentAt), lte(groups.exchangeAt, now)));
  for (const g of due) {
    const claimed = await db
      .update(groups)
      .set({ codesSentAt: now })
      .where(and(eq(groups.id, g.id), isNull(groups.codesSentAt)))
      .returning({ id: groups.id });
    if (claimed.length !== 1) continue;
    const list = await db
      .select({ receiverId: assignments.receiverId, code: assignments.pickupCode })
      .from(assignments)
      .where(eq(assignments.groupId, g.id));
    for (const a of list) {
      if (!a.code) continue;
      await notify(a.receiverId, g.place ? 'pickup_code_place' : 'pickup_code', g.id, {
        group: g.name,
        code: a.code,
        place: g.place ?? '',
      });
    }
    emitToUsers(
      list.map((a) => a.receiverId),
      'group:updated',
      { groupId: g.id },
    );
  }
}

export function startCron(log: (m: string) => void) {
  let running = false;
  cron.schedule('* * * * *', async () => {
    if (running) return;
    running = true;
    try {
      await autoDraws();
      await exchangeReminders();
      await officePickupCodes();
    } catch (e: any) {
      log(`cron error: ${e.message}`);
    } finally {
      running = false;
    }
  });
}
