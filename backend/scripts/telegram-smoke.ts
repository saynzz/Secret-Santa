import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

const TG_PORT = 3901;
const APP_PORT = Number(process.env.TG_SMOKE_PORT ?? 3902);
const API = `http://localhost:${APP_PORT}/api`;
const TOKEN = 'test-bot-token';
const SUPPORT_CHAT = -100500;

type Sent = { chat_id: string; text: string; reply_markup?: { inline_keyboard: { text: string; url: string }[][] } };
const sent: Sent[] = [];
const queue: unknown[] = [];
const calls: string[] = [];
let updateId = 1;
let failures = 0;

function check(cond: unknown, msg: string) {
  if (cond) console.log('  ✓', msg);
  else {
    failures++;
    console.error('  ✗', msg);
  }
}

const tg = createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', async () => {
    const method = req.url!.split('/').pop()!;
    calls.push(method);
    const body = raw ? JSON.parse(raw) : {};
    const ok = (result: unknown) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true, result }));
    };
    if (!req.url!.startsWith(`/bot${TOKEN}/`)) return res.writeHead(401).end(JSON.stringify({ ok: false, description: 'bad token' }));
    if (method === 'getMe') return ok({ id: 1, is_bot: true, username: 'santa_test_bot' });
    if (method === 'sendMessage') {
      sent.push(body);
      return ok({ message_id: sent.length });
    }
    if (method === 'getUpdates') {
      const deadline = Date.now() + 1500;
      while (!queue.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
      return ok(queue.splice(0));
    }
    return ok(true);
  });
});

function sayInGroup(text: string, replyTo?: unknown) {
  queue.push({
    update_id: updateId++,
    message: { message_id: updateId, chat: { id: SUPPORT_CHAT, type: 'supergroup' }, from: { id: 1, first_name: 'Админ' }, text, ...(replyTo ? { reply_to_message: replyTo } : {}) },
  });
}

function say(chatId: number, text: string, from: Record<string, unknown> = {}) {
  queue.push({
    update_id: updateId++,
    message: { chat: { id: chatId, type: 'private' }, from: { id: chatId, first_name: 'Тест', language_code: 'ru', ...from }, text },
  });
}

async function waitFor<T>(fn: () => T | undefined | null | false, ms = 6000): Promise<T | undefined> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
  return undefined;
}

async function call(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const lastTo = (chatId: number) => [...sent].reverse().find((m) => String(m.chat_id) === String(chatId));

async function main() {
  await new Promise<void>((r) => tg.listen(TG_PORT, r));
  const app = spawn('npx', ['tsx', 'src/index.ts'], {
    env: {
      ...process.env,
      PORT: String(APP_PORT),
      TELEGRAM_BOT_TOKEN: TOKEN,
      TELEGRAM_BOT_USERNAME: '',
      TELEGRAM_API_BASE: `http://localhost:${TG_PORT}`,
      TELEGRAM_SUPPORT_CHAT_ID: String(SUPPORT_CHAT),
      FRONTEND_URL: 'https://santa.example.com',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  app.stdout.on('data', (d) => (log += d));
  app.stderr.on('data', (d) => (log += d));
  try {
    const up = await waitFor(() => log.includes('@santa_test_bot'), 30000);
    if (!up) throw new Error(`сервер не запустился:\n${log}`);

    console.log('1. Настройка бота');
    check(calls.includes('setMyCommands') && calls.includes('setMyDescription'), 'команды и описание бота выставлены при старте');
    const opts = await call('GET', '/auth/options');
    check(opts.body.telegram?.bot === 'santa_test_bot', 'имя бота узнано через getMe, без TELEGRAM_BOT_USERNAME');
    check(opts.body.support?.url === 'https://t.me/santa_test_bot?start=support', 'сайт получает ссылку на поддержку');
    check(calls.includes('setMyCommands'), 'в меню бота есть команды');

    console.log('2. Вход через Telegram');
    const start = await call('POST', '/auth/telegram/start');
    check(start.status === 200 && start.body.url === `https://t.me/santa_test_bot?start=login_${start.body.code}`, 'ссылка на вход ведёт в бота');
    check((await call('POST', '/auth/telegram/check', undefined, { code: start.body.code })).body.status === 'pending', 'до подтверждения — ожидание');
    say(5001, `/start login_${start.body.code}`, { first_name: 'Айгерим', last_name: 'Т.' });
    const ok = await waitFor(() => lastTo(5001));
    check(ok?.text.includes('Вход подтверждён') && ok.reply_markup?.inline_keyboard[0][0].url === 'https://santa.example.com', 'бот подтвердил вход и дал кнопку на сайт');
    const confirmed = await call('POST', '/auth/telegram/check', undefined, { code: start.body.code });
    check(confirmed.body.status === 'confirmed' && confirmed.body.token, 'сайт получил токен');
    check(confirmed.body.user.name === 'Айгерим Т.' && confirmed.body.user.email === null && confirmed.body.user.telegramLinked, 'аккаунт создан по имени из Telegram, уведомления уже подключены');
    check((await call('POST', '/auth/telegram/check', undefined, { code: start.body.code })).body.status === 'expired', 'код входа одноразовый');
    const tgUser = confirmed.body;

    const again = await call('POST', '/auth/telegram/start');
    say(5001, `/start login_${again.body.code}`);
    await waitFor(() => sent.filter((m) => String(m.chat_id) === '5001').length >= 3);
    const second = await call('POST', '/auth/telegram/check', undefined, { code: again.body.code });
    check(second.body.user?.id === tgUser.user.id, 'повторный вход — тот же аккаунт');
    check((await call('POST', '/auth/telegram/check', undefined, { code: 'f'.repeat(24) })).body.status === 'expired', 'неизвестный код не пускает');
    check((await call('POST', '/auth/telegram/check', undefined, { code: 'xx' })).status === 400, 'мусорный код отклонён');

    console.log('3. Подключение Telegram к обычному аккаунту');
    const reg = await call('POST', '/auth/register', undefined, { email: `tg.${Date.now()}@test.kz`, password: 'secret123', name: 'Болат' });
    const link = await call('POST', '/me/telegram/link', reg.body.token);
    const linkCode = new URL(link.body.url).searchParams.get('start')!;
    check(link.body.url.startsWith('https://t.me/santa_test_bot?start='), 'ссылка подключения ведёт в бота');
    say(5002, `/start ${linkCode}`);
    const linked = await waitFor(() => lastTo(5002));
    check(linked?.text.includes('Болат'), 'бот поприветствовал по имени');
    check((await call('GET', '/me', reg.body.token)).body.telegramLinked === true, 'аккаунт отмечен как подключённый');

    console.log('4. Команды бота');
    const g = await call('POST', '/groups', tgUser.token, {
      name: 'Офис ТГ',
      budget: 5000,
      currency: 'KZT',
      drawAt: new Date(Date.now() + 86400000).toISOString(),
      exchangeAt: new Date(Date.now() + 5 * 86400000).toISOString(),
    });
    const before = sent.length;
    await call('POST', `/invites/${g.body.inviteCode}/join`, reg.body.token);
    const joined = await waitFor(() => sent.slice(before).find((m) => String(m.chat_id) === '5001'));
    check(joined?.text.includes('Болат') && joined.text.includes('Офис ТГ') && joined.text.includes('2'), 'организатору пришло: новый участник');
    await call('POST', `/invites/${g.body.inviteCode}/join`, reg.body.token);
    await new Promise((r) => setTimeout(r, 400));
    check(sent.slice(before).filter((m) => String(m.chat_id) === '5001').length === 1, 'повторное вступление не дублирует уведомление');

    say(5002, '/groups');
    const groupsMsg = await waitFor(() => sent.slice(before).find((m) => String(m.chat_id) === '5002' && m.text.includes('Офис ТГ')));
    check(groupsMsg?.text.includes('Жеребьёвка'), '/groups показывает группы и дату жеребьёвки');
    check(groupsMsg?.reply_markup?.inline_keyboard[0][0].url === `https://santa.example.com/groups/${g.body.id}`, 'у группы есть кнопка-ссылка');

    say(7777, '/groups');
    check((await waitFor(() => lastTo(7777)))?.text.includes('не связан'), 'незнакомому чату /groups подсказывает подключиться');
    say(5002, '/help');
    check((await waitFor(() => sent.slice(before).find((m) => String(m.chat_id) === '5002' && m.text.includes('/support —'))))?.text, '/help показывает команды, включая поддержку');

    console.log('5. Поддержка');
    say(5002, '/start support');
    check((await waitFor(() => sent.slice(before).find((m) => String(m.chat_id) === '5002' && m.text.includes('Поддержка'))))?.text, 'ссылка с сайта открывает поддержку в боте');
    say(5002, 'Не могу вступить в группу, пишет что код неверный');
    const ticket = await waitFor(() => sent.find((m) => String(m.chat_id) === String(SUPPORT_CHAT) && m.text.includes('код неверный')));
    check(ticket?.text.includes('#u5002 ru') && ticket.text.includes('Болат'), 'вопрос пришёл в чат команды с меткой и именем аккаунта');
    check((await waitFor(() => sent.slice(before).find((m) => String(m.chat_id) === '5002' && m.text.includes('передан команде'))))?.text, 'пользователь получил подтверждение');
    sayInGroup('Проверьте, что код из 6 символов, и попробуйте ещё раз', { from: { is_bot: true }, text: ticket?.text });
    const answer = await waitFor(() => sent.find((m) => String(m.chat_id) === '5002' && m.text.includes('Ответ поддержки')));
    check(answer?.text.includes('код из 6 символов'), 'ответ реплаем вернулся пользователю');
    check(await waitFor(() => sent.find((m) => String(m.chat_id) === String(SUPPORT_CHAT) && m.text === 'Ответ отправлен')), 'команде пришло подтверждение отправки');
    const sentBefore = sent.length;
    sayInGroup('просто болтаем в чате команды');
    sayInGroup('ответ не тому', { from: { is_bot: false }, text: 'что-то' });
    await new Promise((r) => setTimeout(r, 600));
    check(!sent.slice(sentBefore).some((m) => String(m.chat_id) === '5002'), 'обычные сообщения команды пользователям не уходят');
    sayInGroup('/chatid@santa_test_bot');
    check(await waitFor(() => sent.find((m) => m.text === `chat_id: ${SUPPORT_CHAT}`)), '/chatid подсказывает id чата для настройки');
    say(5003, '/start login_' + 'a'.repeat(24));
    check((await waitFor(() => lastTo(5003)))?.text.includes('устарела'), 'просроченная ссылка входа — понятное сообщение');

    say(5002, '/stop');
    await waitFor(() => lastTo(5002)?.text.includes('отключены'));
    check((await call('GET', '/me', reg.body.token)).body.telegramLinked === false, '/stop отключает уведомления');
  } finally {
    try {
      process.kill(-app.pid!, 'SIGTERM');
    } catch {
      app.kill();
    }
    tg.close();
  }
  if (failures) {
    console.error(`\n❌ Провалено проверок: ${failures}`);
    process.exit(1);
  }
  console.log('\n✅ Telegram: все проверки пройдены');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
