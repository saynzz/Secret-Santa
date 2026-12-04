import { and, count, desc, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, notifications } from '../db/index.js';
import { requireAuth } from '../lib/auth.js';
import { notification } from '../lib/serializers.js';
import { ids, parse } from '../lib/validate.js';

export async function notificationRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/notifications', async (req) => {
    const { limit } = parse(
      z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) }),
      req.query,
    );
    const mine = eq(notifications.userId, req.userId);
    const [items, [unread]] = await Promise.all([
      db.select().from(notifications).where(mine).orderBy(desc(notifications.createdAt)).limit(limit),
      db.select({ n: count() }).from(notifications).where(and(mine, isNull(notifications.readAt))),
    ]);
    return { items: items.map(notification), unread: unread.n };
  });

  app.post('/notifications/read-all', async (req) => {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, req.userId), isNull(notifications.readAt)));
    return { ok: true };
  });

  app.post('/notifications/:nid/read', async (req) => {
    const { nid } = ids(req.params, 'nid');
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.id, nid), eq(notifications.userId, req.userId)));
    return { ok: true };
  });
}
