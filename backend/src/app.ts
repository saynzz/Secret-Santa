import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { config } from './config.js';
import { ApiError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { chatRoutes } from './routes/chat.js';
import { deliveryRoutes } from './routes/delivery.js';
import { giftRoutes } from './routes/gifts.js';
import { groupRoutes } from './routes/groups.js';
import { linkPreviewRoutes } from './routes/linkPreview.js';
import { meRoutes } from './routes/me.js';
import { notificationRoutes } from './routes/notifications.js';
import { wishlistRoutes } from './routes/wishlist.js';
import { initRealtime } from './services/realtime.js';

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? true, bodyLimit: 2 * 1024 * 1024, trustProxy: true });

  await app.register(cors, {
    origin: config.FRONTEND_URL.split(','),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['content-type', 'authorization', 'x-courier-token'],
  });
  await app.register(rateLimit, { global: false });

  const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' ws: wss:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Content-Security-Policy', CSP);
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof ApiError) {
      return reply
        .code(err.status)
        .send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const status = err.statusCode;
    if (status === 429) {
      return reply.code(429).send({ error: { code: 'RATE_LIMIT', message: 'Слишком много попыток, подождите минуту' } });
    }
    if (status && status < 500) {
      return reply.code(status).send({ error: { code: 'BAD_REQUEST', message: err.message } });
    }
    req.log.error(err);
    return reply.code(500).send({ error: { code: 'INTERNAL', message: 'Ошибка сервера' } });
  });

  app.get('/api/health', async () => ({ ok: true }));

  await app.register(
    async (api) => {
      await api.register(authRoutes);
      await api.register(meRoutes);
      await api.register(groupRoutes);
      await api.register(wishlistRoutes);
      await api.register(giftRoutes);
      await api.register(chatRoutes);
      await api.register(notificationRoutes);
      await api.register(linkPreviewRoutes);
      await api.register(deliveryRoutes);
    },
    { prefix: '/api' },
  );

  const staticDir = config.STATIC_DIR || fileURLToPath(new URL('../../frontend/dist', import.meta.url));
  if (existsSync(join(staticDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: staticDir, wildcard: false, maxAge: '1h' });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api') && !req.url.startsWith('/socket.io')) {
        return reply.header('cache-control', 'no-cache').sendFile('index.html');
      }
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Не найдено' } });
    });
    app.log.info(`Раздаю фронт из ${staticDir}`);
  }

  initRealtime(app.server);
  return app;
}
