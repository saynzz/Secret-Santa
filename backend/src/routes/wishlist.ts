import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, memberships, wishlistItems } from '../db/index.js';
import { requireMember } from '../lib/access.js';
import { requireAuth } from '../lib/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import type { Group } from '../db/schema.js';
import { httpUrl, imageDataUrl } from '../lib/images.js';
import { fetchImageAsDataUrl } from '../services/linkPreview.js';
import { wishlist, wishlistItem } from '../lib/serializers.js';
import { ids, parse } from '../lib/validate.js';

const metaSchema = z.object({
  dontGift: z.string().trim().max(1000).nullable().optional(),
  sizes: z.string().trim().max(300).nullable().optional(),
  interests: z.string().trim().max(1000).nullable().optional(),
});

export const MAX_EXTRA_LINKS = 4;

const itemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  comment: z.string().trim().max(1000).nullable().optional(),
  url: httpUrl().nullable().optional(),
  links: z.array(httpUrl()).max(MAX_EXTRA_LINKS).optional(),
  priority: z.boolean().optional(),
  imageUrl: z.union([httpUrl(), imageDataUrl(400)]).nullable().optional(),
  price: z.number().int().min(0).nullable().optional(),
  currency: z.string().trim().length(3).toUpperCase().nullable().optional(),
});

function priceRules<T extends { price?: number | null; currency?: string | null; url?: string | null; links?: string[] }>(
  body: T,
  group: Group,
): T {
  const out = { ...body };
  if (out.price != null) {
    if (group.budget > 0 && out.price > group.budget) {
      throw badRequest('PRICE_OVER_BUDGET', `Цена не может быть выше бюджета группы: ${group.budget} ${group.currency}`, {
        budget: group.budget,
        currency: group.currency,
      });
    }
    out.currency = group.currency;
  } else if (out.price === null) {
    out.currency = null;
  }
  if (out.links) {
    const main = out.url ?? null;
    out.links = [...new Set(out.links.map((l) => l.trim()))].filter((l) => l && l !== main);
  }
  return out;
}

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
    .orderBy(desc(wishlistItems.priority), asc(wishlistItems.createdAt));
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
    const { group, membership } = await requireMember(id, req.userId);
    const body = await internalizeImage(priceRules(parse(itemSchema, req.body), group));
    const [item] = await db
      .insert(wishlistItems)
      .values({ ...body, membershipId: membership.id })
      .returning();
    reply.code(201);
    return wishlistItem(item);
  });

  app.patch('/groups/:id/wishlist/items/:itemId', async (req) => {
    const { id, itemId } = ids(req.params, 'id', 'itemId');
    const { group, membership } = await requireMember(id, req.userId);
    const body = await internalizeImage(priceRules(parse(itemSchema.partial(), req.body), group));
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
