import { randomBytes } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { config } from '../config.js';
import { db, groups, memberships, users } from '../db/index.js';
import { t } from './texts.js';

const API = () => `${config.TELEGRAM_API_BASE.replace(/\/$/, '')}/bot${config.TELEGRAM_BOT_TOKEN}`;
export const telegramEnabled = () => Boolean(config.TELEGRAM_BOT_TOKEN);

let resolvedUsername = config.TELEGRAM_BOT_USERNAME.replace(/^@/, '');
export const botUsername = () => resolvedUsername;
export const supportEnabled = () => telegramEnabled() && Boolean(config.TELEGRAM_SUPPORT_CHAT_ID.trim());
const supportChat = () => config.TELEGRAM_SUPPORT_CHAT_ID.trim();

type Locale = 'ru' | 'kk' | 'en';
const LOCALES: Locale[] = ['ru', 'kk', 'en'];

const SEND_METHODS = new Set(['sendMessage', 'copyMessage']);
const SEND_INTERVAL_MS = 40;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let sendQueue: Promise<void> = Promise.resolve();
let nextSendAt = 0;

function sendSlot(): Promise<void> {
  const slot = sendQueue.then(async () => {
    const wait = nextSendAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextSendAt = Date.now() + SEND_INTERVAL_MS;
  });
  sendQueue = slot;
  return slot;
}

type TgResponse = { ok: boolean; result?: any; description?: string; error_code?: number; parameters?: { retry_after?: number } };

async function call(method: string, body: unknown, attempt = 0): Promise<any> {
  if (SEND_METHODS.has(method)) await sendSlot();
  const res = await fetch(`${API()}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as TgResponse;
  if (!json.ok && json.error_code === 429 && attempt < 5) {
    const retry = Math.min(Math.max(json.parameters?.retry_after ?? 1, 1), 60);
    nextSendAt = Math.max(nextSendAt, Date.now() + retry * 1000);
    await sleep(retry * 1000);
    return call(method, body, attempt + 1);
  }
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description}`);
  return json.result;
}

const siteUrl = () => config.FRONTEND_URL.split(',')[0].replace(/\/$/, '');
const isPublicUrl = (url: string) => /^https:\/\//.test(url) && !/^https?:\/\/(localhost|127\.|0\.0\.0\.0)/.test(url);

type Button = { text: string; url: string };

export async function sendTelegram(chatId: string, text: string, url?: string, locale = 'ru', extra: Button[] = []) {
  if (!telegramEnabled()) return;
  const body: Record<string, unknown> = { chat_id: chatId, text, disable_web_page_preview: true };
  const buttons: Button[] = [...extra];
  if (url && isPublicUrl(url)) buttons.unshift({ text: t('open_button', locale), url });
  else if (url) body.text = `${text}\n${url}`;
  const usable = buttons.filter((b) => isPublicUrl(b.url));
  if (usable.length) body.reply_markup = { inline_keyboard: usable.map((b) => [b]) };
  await call('sendMessage', body);
}

export type TelegramProfile = {
  chatId: string;
  firstName: string;
  lastName: string;
  languageCode: string;
};

type PendingLogin = { expiresAt: number; profile: TelegramProfile | null };
const LOGIN_TTL_MS = 10 * 60 * 1000;
const pendingLogins = new Map<string, PendingLogin>();

function sweepLogins() {
  const now = Date.now();
  for (const [code, p] of pendingLogins) if (p.expiresAt < now) pendingLogins.delete(code);
}

export function createTelegramLogin() {
  sweepLogins();
  const code = randomBytes(12).toString('hex');
  pendingLogins.set(code, { expiresAt: Date.now() + LOGIN_TTL_MS, profile: null });
  return { code, url: `https://t.me/${botUsername()}?start=login_${code}`, expiresInSec: LOGIN_TTL_MS / 1000 };
}

export function checkTelegramLogin(code: string): { status: 'pending' | 'expired' } | { status: 'confirmed'; profile: TelegramProfile } {
  const p = pendingLogins.get(code);
  if (!p || p.expiresAt < Date.now()) {
    pendingLogins.delete(code);
    return { status: 'expired' };
  }
  if (!p.profile) return { status: 'pending' };
  pendingLogins.delete(code);
  return { status: 'confirmed', profile: p.profile };
}

export function localeOf(languageCode: string): Locale {
  const lang = languageCode.toLowerCase();
  return lang.startsWith('kk') ? 'kk' : lang.startsWith('en') ? 'en' : 'ru';
}

const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

const fmtDate = (d: Date, locale: Locale) => {
  const opts = { timeZone: 'Asia/Almaty' } as const;
  const time = new Intl.DateTimeFormat('ru-RU', { ...opts, hour: '2-digit', minute: '2-digit' }).format(d);
  if (locale === 'kk') {
    const parts = new Intl.DateTimeFormat('en-GB', { ...opts, day: 'numeric', month: 'numeric' }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')!.value;
    const month = Number(parts.find((p) => p.type === 'month')!.value) - 1;
    return `${day} ${KK_MONTHS[month]}, ${time}`;
  }
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ru-RU', { ...opts, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(d);
};

async function groupsText(userId: string, locale: Locale) {
  const rows = await db
    .select({ id: groups.id, name: groups.name, status: groups.status, drawAt: groups.drawAt, exchangeAt: groups.exchangeAt })
    .from(memberships)
    .innerJoin(groups, eq(groups.id, memberships.groupId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(groups.exchangeAt))
    .limit(10);
  if (!rows.length) return { text: t('tg_groups_empty', locale), buttons: [] as Button[] };
  const lines = rows.map((g) => {
    const when =
      g.status === 'OPEN'
        ? t('tg_group_draw', locale, { date: fmtDate(g.drawAt, locale) })
        : g.status === 'DRAWN'
          ? t('tg_group_exchange', locale, { date: fmtDate(g.exchangeAt, locale) })
          : t('tg_group_revealed', locale);
    return `🎄 ${g.name}\n${when}`;
  });
  return {
    text: `${t('tg_groups_title', locale)}\n\n${lines.join('\n\n')}`,
    buttons: rows.slice(0, 5).map((g) => ({ text: g.name.slice(0, 40), url: `${siteUrl()}/groups/${g.id}` })),
  };
}

async function linkedUser(chatId: string) {
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.telegramChatId, chatId), isNull(users.deletedAt)));
  return u ?? null;
}

const TAG_RE = /#u(-?\d+)(?:\s+(ru|kk|en))?/;

async function forwardToSupport(msg: any, locale: Locale) {
  const chatId = String(msg.chat.id);
  const user = await linkedUser(chatId);
  const from = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Без имени';
  const who = [
    `Вопрос в поддержку #u${chatId} ${locale}`,
    `От: ${from}${msg.from?.username ? ` (@${msg.from.username})` : ''}`,
    `Аккаунт: ${user ? `${user.name}, ${user.email.endsWith('@telegram.local') ? 'вход через Telegram' : user.email}` : 'не привязан'}`,
    'Ответьте реплаем на это сообщение, и бот перешлёт ответ.',
  ].join('\n');
  if (msg.text) {
    await call('sendMessage', { chat_id: supportChat(), text: `${who}\n\n${msg.text}`, disable_web_page_preview: true });
  } else {
    await call('copyMessage', {
      chat_id: supportChat(),
      from_chat_id: chatId,
      message_id: msg.message_id,
      caption: `${who}${msg.caption ? `\n\n${msg.caption}` : ''}`.slice(0, 1024),
    });
  }
  await sendTelegram(chatId, t('tg_support_received', locale), undefined, locale);
}

async function handleSupportReply(msg: any) {
  const original = msg.reply_to_message;
  if (!original?.from?.is_bot) return;
  const tag = String(original.text ?? original.caption ?? '').match(TAG_RE);
  if (!tag) return;
  const userChat = tag[1];
  const locale = (tag[2] as Locale) ?? 'ru';
  if (msg.text) {
    await call('sendMessage', { chat_id: userChat, text: `${t('tg_support_answer', locale)}\n\n${msg.text}`, disable_web_page_preview: true });
  } else {
    await call('sendMessage', { chat_id: userChat, text: t('tg_support_answer', locale) });
    await call('copyMessage', { chat_id: userChat, from_chat_id: msg.chat.id, message_id: msg.message_id });
  }
  await call('sendMessage', { chat_id: msg.chat.id, text: 'Ответ отправлен', reply_to_message_id: msg.message_id }).catch(() => {});
}

async function handleUpdate(update: any) {
  const msg = update.message;
  if (!msg?.chat) return;
  const rawText = String(msg.text ?? '').trim();
  const firstWord = rawText.split(/\s+/, 1)[0] ?? '';
  const bareCommand = firstWord.startsWith('/') ? firstWord.split('@')[0] : '';

  if (bareCommand === '/chatid') {
    return call('sendMessage', { chat_id: msg.chat.id, text: `chat_id: ${msg.chat.id}` });
  }
  if (msg.chat.type !== 'private') {
    if (supportEnabled() && String(msg.chat.id) === supportChat()) await handleSupportReply(msg);
    return;
  }
  if (!msg.text) {
    if (supportEnabled() && (msg.photo || msg.document)) {
      return forwardToSupport(msg, localeOf(String(msg.from?.language_code ?? 'ru')));
    }
    return;
  }
  const chatId = String(msg.chat.id);
  const locale = localeOf(String(msg.from?.language_code ?? 'ru'));
  const [rawCommand, arg] = msg.text.trim().split(/\s+/, 2);
  const command = rawCommand.split('@')[0];
  const site = siteUrl();
  const openSite = [{ text: t('tg_open_site', locale), url: site }];

  if ((command === '/start' && arg === 'support') || command === '/support') {
    return sendTelegram(chatId, t(supportEnabled() ? 'tg_support_intro' : 'tg_support_off', locale), undefined, locale);
  }

  if (command === '/start' && arg?.startsWith('login_')) {
    const pending = pendingLogins.get(arg.slice(6));
    if (!pending || pending.expiresAt < Date.now() || pending.profile) {
      return sendTelegram(chatId, t('tg_login_expired', locale), undefined, locale, [{ text: t('tg_open_site', locale), url: `${site}/login` }]);
    }
    pending.profile = {
      chatId,
      firstName: String(msg.from?.first_name ?? ''),
      lastName: String(msg.from?.last_name ?? ''),
      languageCode: String(msg.from?.language_code ?? 'ru'),
    };
    return sendTelegram(chatId, t('tg_login_ok', locale), undefined, locale, openSite);
  }

  if (command === '/start' && arg) {
    const [user] = await db.select().from(users).where(eq(users.telegramLinkCode, arg));
    if (!user) return sendTelegram(chatId, t('tg_unknown_code', locale), undefined, locale, [{ text: t('tg_open_site', locale), url: `${site}/profile` }]);
    await db.transaction(async (tx) => {
      await tx.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId));
      await tx.update(users).set({ telegramChatId: chatId, telegramLinkCode: null }).where(eq(users.id, user.id));
    });
    return sendTelegram(chatId, t('tg_linked', user.locale, { name: user.name }), undefined, user.locale, openSite);
  }

  const user = await linkedUser(chatId);
  const loc = (user?.locale as Locale) ?? locale;

  if (command === '/start') {
    return user
      ? sendTelegram(chatId, t('tg_welcome_back', loc, { name: user.name }), undefined, loc, openSite)
      : sendTelegram(chatId, t('tg_welcome', locale), undefined, locale, [
          { text: t('tg_open_site', locale), url: `${site}/login` },
        ]);
  }

  if (command === '/groups') {
    if (!user) return sendTelegram(chatId, t('tg_need_link', locale), undefined, locale, [{ text: t('tg_open_site', locale), url: `${site}/profile` }]);
    const { text, buttons } = await groupsText(user.id, loc);
    return sendTelegram(chatId, text, undefined, loc, buttons.length ? buttons : openSite);
  }

  if (command === '/stop') {
    await db.update(users).set({ telegramChatId: null }).where(eq(users.telegramChatId, chatId));
    return sendTelegram(chatId, t('tg_unlinked', loc));
  }

  if (!command.startsWith('/') && supportEnabled()) return forwardToSupport(msg, loc);

  return sendTelegram(chatId, t('tg_help', loc), undefined, loc, openSite);
}

async function setupBot(log: (msg: string) => void) {
  const commands = (l: Locale) => [
    { command: 'groups', description: t('tg_cmd_groups', l) },
    { command: 'support', description: t('tg_cmd_support', l) },
    { command: 'help', description: t('tg_cmd_help', l) },
    { command: 'stop', description: t('tg_cmd_stop', l) },
  ];
  try {
    await call('setMyCommands', { commands: commands('ru') });
    for (const l of LOCALES) {
      await call('setMyCommands', { commands: commands(l), language_code: l });
      await call('setMyShortDescription', { short_description: t('tg_short_description', l), language_code: l });
      await call('setMyDescription', { description: t('tg_description', l), language_code: l });
    }
  } catch (e: any) {
    log(`Telegram: не удалось настроить команды: ${e.message}`);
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
    const bot = await call('getMe', {}).catch((e) => {
      log(`Telegram: getMe не удался: ${e.message}`);
      return null;
    });
    if (bot?.username) resolvedUsername = bot.username;
    await setupBot(log);
    log(`Telegram: бот @${resolvedUsername} запущен (long polling)`);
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
  return `https://t.me/${botUsername()}?start=${code}`;
}

