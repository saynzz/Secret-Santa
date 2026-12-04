import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, users } from '../db/index.js';
import { checkPassword, hashPassword, signToken } from '../lib/auth.js';
import { ApiError, conflict } from '../lib/errors.js';
import { me } from '../lib/serializers.js';
import { parse } from '../lib/validate.js';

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

const rateLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', { config: rateLimit }, async (req, reply) => {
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

  app.post('/auth/login', { config: rateLimit }, async (req) => {
    const body = parse(loginSchema, req.body);
    const [user] = await db.select().from(users).where(eq(users.email, body.email));
    if (!user || !(await checkPassword(body.password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
    }
    return { token: signToken(user.id), user: me(user) };
  });
}
