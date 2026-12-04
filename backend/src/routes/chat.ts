import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db, messages } from '../db/index.js';
import { requireAuth } from '../lib/auth.js';
import { notFound } from '../lib/errors.js';
import { chatMessage } from '../lib/serializers.js';
import { ids, parse } from '../lib/validate.js';
import { notify } from '../services/notify.js';
import { emitToUser } from '../services/realtime.js';
import { myAssignment } from './gifts.js';

const sideSchema = z.enum(['recipient', 'santa']);
const listQuery = z.object({
  before: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const sendSchema = z.object({ text: z.string().trim().min(1).max(2000) });

async function resolve(params: unknown, userId: string) {
  const { id } = ids(params, 'id');
  const side = sideSchema.safeParse((params as { side?: string }).side);
  if (!side.success) throw notFound();
  const iAmGiver = side.data === 'recipient';
  const { group, a } = await myAssignment(id, userId, iAmGiver ? 'giver' : 'receiver');
  return { groupId: id, side: side.data, group, a, iAmGiver };
}

export async function chatRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  app.get('/groups/:id/chat/:side', async (req) => {
    const { a, iAmGiver } = await resolve(req.params, req.userId);
    const q = parse(listQuery, req.query);
    const rows = await db
      .select()
      .from(messages)
      .where(
        and(eq(messages.assignmentId, a.id), q.before ? lt(messages.createdAt, q.before) : undefined),
      )
      .orderBy(desc(messages.createdAt))
      .limit(q.limit + 1);
    return {
      messages: rows.slice(0, q.limit).reverse().map((m) => chatMessage(m, iAmGiver)),
      hasMore: rows.length > q.limit,
    };
  });

  app.post('/groups/:id/chat/:side', async (req, reply) => {
    const { groupId, side, group, a, iAmGiver } = await resolve(req.params, req.userId);
    const { text } = parse(sendSchema, req.body);
    const [m] = await db
      .insert(messages)
      .values({ assignmentId: a.id, fromGiver: iAmGiver, text })
      .returning();

    const otherId = iAmGiver ? a.receiverId : a.giverId;
    emitToUser(req.userId, 'chat:message', { groupId, side, message: chatMessage(m, iAmGiver) });
    emitToUser(otherId, 'chat:message', {
      groupId,
      side: iAmGiver ? 'santa' : 'recipient',
      message: chatMessage(m, !iAmGiver),
    });
    await notify(otherId, iAmGiver ? 'chat_from_santa' : 'chat_from_recipient', groupId, {
      group: group.name,
    });

    reply.code(201);
    return chatMessage(m, iAmGiver);
  });

  app.post('/groups/:id/chat/:side/read', async (req) => {
    const { a, iAmGiver } = await resolve(req.params, req.userId);
    const updated = await db
      .update(messages)
      .set({ readAt: new Date() })
      .where(
        and(eq(messages.assignmentId, a.id), eq(messages.fromGiver, !iAmGiver), isNull(messages.readAt)),
      )
      .returning({ id: messages.id });
    return { updated: updated.length };
  });
}
