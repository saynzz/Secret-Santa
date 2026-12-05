import { randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, users } from '../db/index.js';
import { checkPassword, hashPassword, signToken } from '../lib/auth.js';
import { ApiError, conflict } from '../lib/errors.js';
import { me } from '../lib/serializers.js';
import { parse } from '../lib/validate.js';
import { botUsername, checkTelegramLogin, createTelegramLogin, localeOf, sendTelegram, supportEnabled, telegramEnabled, type TelegramProfile } from '../services/telegram.js';
import { t } from '../services/texts.js';

export const TELEGRAM_EMAIL_DOMAIN = 'telegram.local';

async function userForTelegram(p: TelegramProfile) {
  const [linked] = await db
    .select()
    .from(users)
    .where(and(eq(users.telegramChatId, p.chatId), isNull(users.deletedAt)));
  if (linked) return { user: linked, created: false };
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ').trim().slice(0, 60) || 'Санта';
  const email = `tg${p.chatId}@${TELEGRAM_EMAIL_DOMAIN}`;
  const [previous] = await db.select().from(users).where(eq(users.email, email));
  if (previous) {
    const [revived] = await db
      .update(users)
      .set({ telegramChatId: p.chatId, name })
      .where(eq(users.id, previous.id))
      .returning();
    return { user: revived, created: false };
  }
  const [user] = await db
    .insert(users)
    .values({
      email,
      name,
      locale: localeOf(p.languageCode),
      telegramChatId: p.chatId,
      passwordHash: await hashPassword(randomBytes(24).toString('hex')),
    })
    .returning();
  return { user, created: true };
}

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(6).max(200),
  name: z.string().trim().min(1).max(60),
  locale: z.enum(['ru', 'kk', 'en']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const perIp = { rateLimit: { max: 120, timeWindow: '1 minute' } };
const perAccount = {
  rateLimit: {
    max: 10,
    timeWindow: '1 minute',
    hook: 'preHandler' as const,
    keyGenerator: (req: FastifyRequest) => {
      const email = (req.body as { email?: unknown } | undefined)?.email;
      return `${req.ip}:${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
    },
  },
};

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', { config: perIp }, async (req, reply) => {
    const body = parse(registerSchema, req.body);
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, body.email));
    if (exists) throw conflict('EMAIL_TAKEN', 'Этот email уже зарегистрирован');
    const [user] = await db
      .insert(users)
      .values({
        email: body.email,
        name: body.name,
        locale: body.locale ?? 'ru',
        passwordHash: await hashPassword(body.password),
      })
      .returning();
    reply.code(201);
    return { token: signToken(user.id), user: me(user) };
  });

  app.get('/auth/options', async () => ({
    telegram: telegramEnabled() && botUsername() ? { bot: botUsername() } : null,
    support: supportEnabled() && botUsername() ? { url: `https://t.me/${botUsername()}?start=support` } : null,
  }));

  app.post('/auth/telegram/start', { config: perIp }, async () => {
    if (!telegramEnabled() || !botUsername()) throw new ApiError(503, 'TELEGRAM_DISABLED', 'Вход через Telegram не настроен на сервере');
    return createTelegramLogin();
  });

  app.post('/auth/telegram/check', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (req) => {
    const { code } = parse(z.object({ code: z.string().regex(/^[0-9a-f]{24}$/) }), req.body);
    const r = checkTelegramLogin(code);
    if (r.status !== 'confirmed') return { status: r.status };
    const { user, created } = await userForTelegram(r.profile);
    if (created) {
      sendTelegram(r.profile.chatId, t('tg_linked', user.locale, { name: user.name }), undefined, user.locale).catch(() => {});
    }
    return { status: 'confirmed', token: signToken(user.id), user: me(user) };
  });

  app.post('/auth/login', { config: perAccount }, async (req) => {
    const body = parse(loginSchema, req.body);
    const [user] = await db.select().from(users).where(eq(users.email, body.email));
    if (!user || !(await checkPassword(body.password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
    }
    return { token: signToken(user.id), user: me(user) };
  });
}
