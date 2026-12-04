import { eq } from 'drizzle-orm';
import { config } from '../config.js';
import { db, users } from '../db/index.js';
import { t } from './texts.js';

const API = () => `https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}`;
export const telegramEnabled = () => Boolean(config.TELEGRAM_BOT_TOKEN);

async function call(method: string, body: unknown) {
  const res = await fetch(`${API()}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; result?: any; description?: string };
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description}`);
  return json.result;
}

const isPublicUrl = (url: string) => !/^https?:\/\/(localhost|127\.|0\.0\.0\.0)/.test(url);

export async function sendTelegram(chatId: string, text: string, url?: string, locale = 'ru') {
  if (!telegramEnabled()) return;
  const body: Record<string, unknown> = { chat_id: chatId, text, disable_web_page_preview: true };
  if (url && isPublicUrl(url)) {
    body.reply_markup = { inline_keyboard: [[{ text: t('open_button', locale), url }]] };
  } else if (url) {
    body.text = `${text}\n${url}`;
  }
  await call('sendMessage', body);
}

async function handleUpdate(update: any) {
  const msg = update.message;
  if (!msg?.text || msg.chat?.type !== 'private') return;
  const chatId = String(msg.chat.id);
  const lang = String(msg.from?.language_code ?? 'ru');
  const locale = lang.startsWith('kk') ? 'kk' : lang.startsWith('en') ? 'en' : 'ru';
  const [command, code] = msg.text.trim().split(/\s+/, 2);

  if (command === '/start') {
    const [user] = code
      ? await db.select().from(users).where(eq(users.telegramLinkCode, code))
      : [];
    if (!user) return sendTelegram(chatId, t('tg_unknown_code', locale));
    await db.transaction(async (tx) => {
      await tx.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId));
      await tx
        .update(users)
        .set({ telegramChatId: chatId, telegramLinkCode: null })
        .where(eq(users.id, user.id));
    });
    return sendTelegram(chatId, t('tg_linked', user.locale));
  }

  if (command === '/stop') {
    await db.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId));
    return sendTelegram(chatId, t('tg_unlinked', locale));
  }
}

export function startTelegramPolling(log: (msg: string) => void) {
  if (!telegramEnabled()) {
    log('Telegram: TELEGRAM_BOT_TOKEN не задан, бот выключен');
    return;
  }
  let offset = 0;
  let stopped = false;
  const loop = async () => {
    await call('deleteWebhook', {}).catch(() => {});
    log('Telegram: бот запущен (long polling)');
    while (!stopped) {
      try {
        const updates = await call('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        for (const u of updates) {
          offset = u.update_id + 1;
          await handleUpdate(u).catch((e) => log(`Telegram update error: ${e.message}`));
        }
      } catch (e: any) {
        log(`Telegram polling error: ${e.message}`);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  };
  void loop();
  return () => {
    stopped = true;
  };
}

export function telegramLinkUrl(code: string) {
  return `https://t.me/${config.TELEGRAM_BOT_USERNAME}?start=${code}`;
}
