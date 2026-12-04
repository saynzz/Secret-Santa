import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import cron from 'node-cron';
import { config } from '../config.js';
import { db, groups, memberships } from '../db/index.js';
import { ApiError } from '../lib/errors.js';
import { runDraw } from './draw/service.js';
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
      const reason = e instanceof ApiError ? e.message : 'внутренняя ошибка';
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

export function startCron(log: (m: string) => void) {
  let running = false;
  cron.schedule('* * * * *', async () => {
    if (running) return;
    running = true;
    try {
      await autoDraws();
      await exchangeReminders();
    } catch (e: any) {
      log(`cron error: ${e.message}`);
    } finally {
      running = false;
    }
  });
}
