import { eq } from 'drizzle-orm';
import { config } from '../config.js';
import { db, notifications, users } from '../db/index.js';
import { notification as serialize } from '../lib/serializers.js';
import { emitToUser } from './realtime.js';
import { sendTelegram } from './telegram.js';
import { t } from './texts.js';

export type NotificationType =
  | 'draw_done'
  | 'draw_failed'
  | 'chat_from_santa'
  | 'chat_from_recipient'
  | 'exchange_soon'
  | 'progress'
  | 'revealed'
  | 'thanks_received'
  | 'delivery_requested'
  | 'shipment_sent'
  | 'shipment_delivered'
  | 'shipment_delivered_giver'
  | 'shipment_cancelled'
  | 'shipment_accepted'
  | 'pickup_code'
  | 'pickup_code_place'
  | 'member_joined';

function linkFor(type: NotificationType, groupId: string) {
  const base = `${config.FRONTEND_URL.split(',')[0]}/groups/${groupId}`;
  if (type === 'chat_from_santa') return `${base}/chat/santa`;
  if (type === 'chat_from_recipient') return `${base}/chat/recipient`;
  if (type === 'draw_done' || type === 'exchange_soon' || type === 'thanks_received') return `${base}/recipient`;
  if (type === 'revealed') return `${base}/reveal`;
  if (
    type === 'delivery_requested' ||
    type === 'shipment_sent' ||
    type === 'shipment_accepted' ||
    type === 'shipment_delivered' ||
    type === 'shipment_cancelled'
  )
    return `${base}/delivery`;
  if (type === 'shipment_delivered_giver') return `${base}/recipient`;
  return base;
}

export async function notify(
  userId: string,
  type: NotificationType,
  groupId: string,
  data: Record<string, string | number> = {},
) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.deletedAt) return;
  const [n] = await db.insert(notifications).values({ userId, type, groupId, data }).returning();
  emitToUser(userId, 'notification', serialize(n));
  if (user.telegramChatId) {
    sendTelegram(user.telegramChatId, t(type, user.locale, data), linkFor(type, groupId), user.locale).catch(
      (e) => console.error('telegram send failed:', e.message),
    );
  }
}

export async function notifyMany(
  userIds: string[],
  type: NotificationType,
  groupId: string,
  data: Record<string, string | number> = {},
) {
  await Promise.all(userIds.map((id) => notify(id, type, groupId, data)));
}
