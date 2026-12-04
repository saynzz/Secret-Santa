import { and, asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, memberships, wishlistItems } from '../db/index.js';
import { requireMember } from '../lib/access.js';
import { requireAuth } from '../lib/auth.js';
import { notFound } from '../lib/errors.js';
import { httpUrl, imageDataUrl } from '../lib/images.js';
import { fetchImageAsDataUrl } from '../services/linkPreview.js';
import { wishlist, wishlistItem } from '../lib/serializers.js';
import { ids, parse } from '../lib/validate.js';

const metaSchema = z.object({
  dontGift: z.string().trim().max(1000).nullable().optional(),
  sizes: z.string().trim().max(300).nullable().optional(),
});

const itemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  comment: z.string().trim().max(1000).nullable().optional(),
  url: httpUrl().nullable().optional(),
  imageUrl: z.union([httpUrl(), imageDataUrl(400)]).nullable().optional(),
  price: z.number().int().min(0).nullable().optional(),
  currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
});

async function internalizeImage<T extends { imageUrl?: string | null }>(body: T): Promise<T> {
  if (body.imageUrl && /^https?:/i.test(body.imageUrl)) {
    return { ...body, imageUrl: await fetchImageAsDataUrl(body.imageUrl).catch(() => null) };
  }
  return body;
}

export async function loadWishlist(membershipId: string) {
  const [m] = await db.select().from(memberships).where(eq(memberships.id, membershipId));
  const items = await db
    .select()
    .from(wishlistItems)
    .where(eq(wishlistItems.membershipId, membershipId))
    .orderBy(asc(wishlistItems.createdAt));
  return wishlist(m, items);
}

export async function wishlistRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/groups/:id/wishlist', async (req) => {
    const { id } = ids(req.params, 'id');
    const { membership } = await requireMember(id, req.userId);
    return loadWishlist(membership.id);
  });

  app.put('/groups/:id/wishlist', async (req) => {
    const { id } = ids(req.params, 'id');
    const { membership } = await requireMember(id, req.userId);
    const body = parse(metaSchema, req.body);
    if (Object.keys(body).length) {
      await db.update(memberships).set(body).where(eq(memberships.id, membership.id));
    }
    return loadWishlist(membership.id);
  });

  app.post('/groups/:id/wishlist/items', async (req, reply) => {
    const { id } = ids(req.params, 'id');
    const { membership } = await requireMember(id, req.userId);
    const body = await internalizeImage(parse(itemSchema, req.body));
    const [item] = await db
      .insert(wishlistItems)
      .values({ ...body, membershipId: membership.id })
      .returning();
    reply.code(201);
    return wishlistItem(item);
  });

  app.patch('/groups/:id/wishlist/items/:itemId', async (req) => {
    const { id, itemId } = ids(req.params, 'id', 'itemId');
    const { membership } = await requireMember(id, req.userId);
    const body = await internalizeImage(parse(itemSchema.partial(), req.body));
    const own = and(eq(wishlistItems.id, itemId), eq(wishlistItems.membershipId, membership.id));
    const [item] = Object.keys(body).length
      ? await db.update(wishlistItems).set(body).where(own).returning()
      : await db.select().from(wishlistItems).where(own);
    if (!item) throw notFound('Позиция не найдена');
    return wishlistItem(item);
  });

  app.delete('/groups/:id/wishlist/items/:itemId', async (req, reply) => {
    const { id, itemId } = ids(req.params, 'id', 'itemId');
    const { membership } = await requireMember(id, req.userId);
    await db
      .delete(wishlistItems)
      .where(and(eq(wishlistItems.id, itemId), eq(wishlistItems.membershipId, membership.id)));
    reply.code(204);
  });
}
