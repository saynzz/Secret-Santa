import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../lib/auth.js';
import { ApiError } from '../lib/errors.js';
import { httpUrl } from '../lib/images.js';
import { parse } from '../lib/validate.js';
import { linkPreview, PreviewError } from '../services/linkPreview.js';

export async function linkPreviewRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.post('/link-preview', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const { url } = parse(z.object({ url: httpUrl() }), req.body);
    try {
      return await linkPreview(url);
    } catch (e) {
      const reason = e instanceof PreviewError ? e.message : 'сайт не ответил';
      req.log.info({ url, reason }, 'link preview failed');
      throw new ApiError(422, 'LINK_PREVIEW_FAILED', `Не удалось подтянуть товар (${reason}). Заполните вручную.`);
    }
  });
}
