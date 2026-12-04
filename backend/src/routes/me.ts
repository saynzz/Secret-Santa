import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, users } from '../db/index.js';
import { requireAuth } from '../lib/auth.js';
import { badRequest } from '../lib/errors.js';
import { avatarSchema } from '../lib/images.js';
import { me } from '../lib/serializers.js';
import { parse } from '../lib/validate.js';
import { deleteAccount } from '../services/deleteAccount.js';
import { telegramEnabled, telegramLinkUrl } from '../services/telegram.js';

const patchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  avatarUrl: avatarSchema.nullable().optional(),
  locale: z.enum(['ru', 'kk', 'en']).optional(),
});

export async function meRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/me', async (req) => {
    const [user] = await db.select().from(users).where(eq(users.id, req.userId));
    return me(user);
  });

  app.patch('/me', async (req) => {
    const body = parse(patchSchema, req.body);
    if (Object.keys(body).length === 0) {
      const [user] = await db.select().from(users).where(eq(users.id, req.userId));
      return me(user);
    }
    const [user] = await db.update(users).set(body).where(eq(users.id, req.userId)).returning();
    return me(user);
  });

  app.delete('/me', async (req, reply) => {
    await deleteAccount(req.userId);
    reply.code(204);
  });

  app.post('/me/telegram/link', async (req) => {
    if (!telegramEnabled()) throw badRequest('TELEGRAM_DISABLED', 'Telegram-бот не настроен на сервере');
    const code = randomBytes(12).toString('hex');
    await db.update(users).set({ telegramLinkCode: code }).where(eq(users.id, req.userId));
    return { url: telegramLinkUrl(code) };
  });

  app.delete('/me/telegram', async (req, reply) => {
    await db
      .update(users)
      .set({ telegramChatId: null, telegramLinkCode: null })
      .where(eq(users.id, req.userId));
    reply.code(204);
  });
}
