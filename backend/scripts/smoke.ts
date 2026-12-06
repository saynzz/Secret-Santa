import { io, type Socket } from 'socket.io-client';

const BASE = process.env.API_URL ?? 'http://localhost:3000';
const API = BASE + '/api';
let failures = 0;
const responsesBeforeReveal: string[] = [];
let revealStarted = false;

function check(cond: unknown, msg: string) {
  if (cond) console.log('  ✓', msg);
  else {
    failures++;
    console.error('  ✗', msg);
  }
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
  if (!revealStarted) responsesBeforeReveal.push(text);
  return { status: res.status, body: text ? JSON.parse(text) : null, raw: text, headers: res.headers };
}

const run = Date.now();
type U = { id: string; name: string; email: string; token: string };

async function register(name: string): Promise<U> {
  const email = `${name.toLowerCase()}.${run}@test.kz`;
  const r = await call('POST', '/auth/register', undefined, { email, password: 'secret123', name });
  if (r.status !== 201) throw new Error(`register ${name}: ${r.raw}`);
  return { id: r.body.user.id, name, email, token: r.body.token };
}

console.log('1. Регистрация и вход');
const [org, b, c, d] = await Promise.all(['Organizer', 'Bota', 'Chingiz', 'Dana'].map(register));
const login = await call('POST', '/auth/login', undefined, { email: org.email, password: 'secret123' });
check(login.status === 200 && login.body.token, 'вход по email/паролю');
check((await call('POST', '/auth/login', undefined, { email: org.email, password: 'wrong' })).status === 401, 'неверный пароль → 401');
check(!login.raw.includes('passwordHash') && !login.raw.includes('$2'), 'хеш пароля не отдаётся');
check((await call('GET', '/me')).status === 401, 'без токена → 401');

console.log('2. Группа и приглашения');
const hour = 3600_000;
const g = await call('POST', '/groups', org.token, {
  name: 'Офис',
  budget: 10000,
  drawAt: new Date(Date.now() + hour).toISOString(),
  exchangeAt: new Date(Date.now() + 2 * hour).toISOString(),
});
check(g.status === 201 && g.body.inviteCode, 'группа создана, есть код приглашения');
const gid = g.body.id as string;
const code = g.body.inviteCode as string;
check((await call('GET', `/invites/${code}`, b.token)).body.name === 'Офис', 'превью приглашения');
for (const u of [b, c, d]) await call('POST', `/invites/${code}/join`, u.token);
const detail = await call('GET', `/groups/${gid}`, b.token);
check(detail.body.members.length === 4, 'в группе 4 участника');
check((await call('GET', `/groups/${gid}`, (await register('Stranger')).token)).status === 404, 'чужой не видит группу');
check((await call('GET', '/groups/not-a-uuid', b.token)).status === 404, 'кривой id → 404, а не 500');

console.log('3. Вишлисты');
await call('PUT', `/groups/${gid}/wishlist`, c.token, { dontGift: 'Носки', sizes: 'M' });
const item = await call('POST', `/groups/${gid}/wishlist/items`, c.token, {
  title: 'Книга',
  url: 'https://example.com/book',
});
check(item.status === 201, 'позиция вишлиста добавлена');
{
  const g = (await call('GET', `/groups/${gid}`, c.token)).body;
  const over = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'Дорогое', price: g.budget + 1 });
  check(over.status === 400 && over.body.error.code === 'PRICE_OVER_BUDGET', 'цену выше бюджета группы указать нельзя');
  const ok = await call('POST', `/groups/${gid}/wishlist/items`, c.token, {
    title: 'Плед',
    price: g.budget,
    currency: 'USD',
    priority: true,
    url: 'https://kaspi.kz/shop/p/pled',
    links: [
      { url: 'https://ozon.kz/pled', price: 8490 },
      { url: 'https://wildberries.kz/pled', price: null },
      { url: 'https://ozon.kz/pled', price: 1 },
      { url: 'https://kaspi.kz/shop/p/pled', price: 2 },
    ],
  });
  check(ok.status === 201 && ok.body.currency === g.currency, 'цена в пределах бюджета принята, валюта — как у группы');
  check(
    JSON.stringify(ok.body.links) ===
      JSON.stringify([
        { url: 'https://ozon.kz/pled', price: 8490 },
        { url: 'https://wildberries.kz/pled', price: null },
      ]),
    'у каждой ссылки своя цена, дубли убраны',
  );
  const linkOver = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'X', links: [{ url: 'https://a.kz/1', price: g.budget + 1 }] });
  check(linkOver.status === 400 && linkOver.body.error.code === 'PRICE_OVER_BUDGET', 'цена у дополнительной ссылки тоже не выше бюджета');
  const legacy = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'Старый формат', links: ['https://a.kz/old'] });
  check(legacy.status === 201 && legacy.body.links[0].url === 'https://a.kz/old' && legacy.body.links[0].price === null, 'ссылки строкой тоже принимаются');
  await call('DELETE', `/groups/${gid}/wishlist/items/${legacy.body.id}`, c.token);
  const tooMany = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'X', links: Array.from({ length: 5 }, (_, i) => `https://a.kz/${i}`) });
  check(tooMany.status === 400, 'больше 4 дополнительных ссылок нельзя');
  const xss = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'X', links: ['javascript:alert(1)'] });
  check(xss.status === 400, 'ссылка javascript: в дополнительных ссылках отклонена');
  const patchOver = await call('PATCH', `/groups/${gid}/wishlist/items/${ok.body.id}`, c.token, { price: g.budget + 100 });
  check(patchOver.status === 400, 'при редактировании цену выше бюджета тоже нельзя');
  const edited = await call('PATCH', `/groups/${gid}/wishlist/items/${ok.body.id}`, c.token, { title: 'Тёплый плед', links: [] });
  check(edited.status === 200 && edited.body.title === 'Тёплый плед' && edited.body.links.length === 0, 'позицию можно отредактировать');
  const meta = await call('PUT', `/groups/${gid}/wishlist`, c.token, { interests: 'горы, кофе, настолки' });
  check(meta.body.interests === 'горы, кофе, настолки', 'увлечения сохранены');
  check(meta.body.items[0].priority === true && meta.body.items[0].title === 'Тёплый плед', '«очень хочу» поднимается в начало списка');
}

console.log('4. Исключения и жеребьёвка');
const ex1 = await call('POST', `/groups/${gid}/exclusions`, org.token, { userAId: org.id, userBId: b.id });
check(ex1.status === 201, 'исключение добавлено');
check((await call('POST', `/groups/${gid}/exclusions`, b.token, { userAId: c.id, userBId: d.id })).status === 403, 'участник не может добавлять исключения');
const ex2 = await call('POST', `/groups/${gid}/exclusions`, org.token, { userAId: org.id, userBId: c.id });
const ex3 = await call('POST', `/groups/${gid}/exclusions`, org.token, { userAId: org.id, userBId: d.id });
const bad = await call('POST', `/groups/${gid}/draw/check`, org.token);
check(bad.status === 400 && bad.body.error.code === 'DRAW_IMPOSSIBLE', `невозможная жеребьёвка: «${bad.body?.error?.message}»`);
await call('DELETE', `/groups/${gid}/exclusions/${ex2.body.id}`, org.token);
await call('DELETE', `/groups/${gid}/exclusions/${ex3.body.id}`, org.token);
check((await call('POST', `/groups/${gid}/draw`, b.token)).status === 403, 'участник не может запустить жеребьёвку');
const drawn = await call('POST', `/groups/${gid}/draw`, org.token);
check(drawn.status === 200, 'жеребьёвка прошла');
check((await call('POST', `/groups/${gid}/draw`, org.token)).status === 409, 'повторная жеребьёвка → 409');
check((await call('POST', `/invites/${code}/join`, (await register('Late')).token)).status === 409, 'после жеребьёвки вступить нельзя');

console.log('5. Анонимность');
const all = [org, b, c, d];
const recipientOf = new Map<string, string>();
for (const u of all) {
  const r = await call('GET', `/groups/${gid}/recipient`, u.token);
  recipientOf.set(u.id, r.body.receiver.id);
}
const receivers = new Set(recipientOf.values());
check(receivers.size === 4, 'каждый получает ровно от одного');
check([...recipientOf].every(([g2, r]) => g2 !== r), 'никто не дарит себе');
check(recipientOf.get(org.id) !== b.id && recipientOf.get(b.id) !== org.id, 'исключение соблюдено');

const orgGroup = await call('GET', `/groups/${gid}`, org.token);
const orgRaw = orgGroup.raw;
check(!/giver|receiver/i.test(orgRaw), 'в ответе группы для организатора нет giver/receiver');
check(orgGroup.body.progress?.total === 4 && Object.keys(orgGroup.body.progress).length === 3, 'организатор видит только агрегированный прогресс');
check((await call('GET', `/groups/${gid}/reveal`, org.token)).status === 409, 'до раскрытия пары не отдаются даже организатору');
check((await call('GET', `/groups/${gid}/exclusions`, b.token)).status === 403, 'исключения видит только организатор');

const santaOfC = all.find((u) => recipientOf.get(u.id) === c.id)!;
const rec = await call('GET', `/groups/${gid}/recipient`, santaOfC.token);
check(rec.body.wishlist.items.length === 2 && rec.body.wishlist.items[0].priority === true && rec.body.wishlist.interests === 'горы, кофе, настолки' && rec.body.wishlist.dontGift === 'Носки', 'даритель видит вишлист получателя');

console.log('5б. ИИ-подсказка подарка');
const ideas = await call('POST', `/groups/${gid}/recipient/gift-ideas`, santaOfC.token, { hint: 'любит кофе' });
check(ideas.status === 200 && ideas.body.ideas.length >= 3, `идеи подарка получены (источник: ${ideas.body?.source})`);
check(ideas.body.ideas.every((i: any) => i.title && i.searchQuery), 'у каждой идеи есть название и поисковый запрос');
check(!ideas.raw.includes(c.id) && !ideas.raw.includes(c.email), 'в ответе нет данных получателя');

console.log('5в. Товар по ссылке (защита от SSRF)');
for (const u of ['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://localhost:3000/api/health']) {
  const r = await call('POST', '/link-preview', b.token, { url: u });
  check(r.status === 422, `внутренний адрес ${u} не открывается`);
}

console.log('5г. Аватар');
const PIXEL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
check((await call('PATCH', '/me', b.token, { avatarUrl: PIXEL })).body.avatarUrl === PIXEL, 'загруженный аватар сохранён');
check((await call('PATCH', '/me', b.token, { avatarUrl: 'data:text/html;base64,PHNjcmlwdD4=' })).status === 400, 'не-картинка в аватаре отклонена');

console.log('5д. Ссылки и картинки не позволяют вычислить Санту');
check((await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'x', url: 'javascript:fetch(1)' })).status === 400, 'ссылка javascript: в вишлисте отклонена (XSS)');
check((await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'x', url: 'data:text/html,<script>1</script>' })).status === 400, 'ссылка data: в вишлисте отклонена');
const pixel = await call('POST', `/groups/${gid}/wishlist/items`, c.token, { title: 'Пиксель', imageUrl: 'https://attacker.example/pixel.gif' });
check(pixel.status === 201 && (pixel.body.imageUrl === null || pixel.body.imageUrl.startsWith('data:image/')), 'внешняя картинка не сохраняется как ссылка (нет трекинг-пикселя)');
await call('DELETE', `/groups/${gid}/wishlist/items/${pixel.body.id}`, c.token);
check((await call('PATCH', '/me', c.token, { avatarUrl: 'https://attacker.example/me.png' })).status === 400, 'внешний аватар отклонён');
const h = (await call('GET', '/health')).headers;
check((h.get('content-security-policy') ?? '').includes("img-src 'self' data:"), 'CSP запрещает картинки с чужих серверов');
check(h.get('referrer-policy') === 'no-referrer', 'Referrer-Policy: no-referrer');

console.log('6. Анонимный чат');
const recipientOfB = all.find((u) => u.id === recipientOf.get(b.id))!;
const socketEvents: string[] = [];
const sock: Socket = io(BASE, { auth: { token: recipientOfB.token }, transports: ['websocket'] });
sock.onAny((event, payload) => socketEvents.push(event + ' ' + JSON.stringify(payload)));
await new Promise<void>((resolve) => sock.on('connect', () => resolve()));
const sent = await call('POST', `/groups/${gid}/chat/recipient`, b.token, { text: 'Привет! Что любишь?' });
check(sent.status === 201 && sent.body.mine === true, 'даритель отправил сообщение');
const inbox = await call('GET', `/groups/${gid}/chat/santa`, recipientOfB.token);
check(inbox.body.messages.length === 1 && inbox.body.messages[0].mine === false, 'получатель видит сообщение как чужое');
check(!inbox.raw.includes(b.id) && !inbox.raw.includes(b.name) && !inbox.raw.includes(b.email), 'в чате получателя нет id/имени/почты дарителя');
await call('POST', `/groups/${gid}/chat/santa`, recipientOfB.token, { text: 'Люблю книги' });
const back = await call('GET', `/groups/${gid}/chat/recipient`, b.token);
check(back.body.messages.length === 2 && back.body.messages[1].mine === false, 'даритель видит ответ');
const notif = await call('GET', '/notifications', recipientOfB.token);
check(notif.body.items.some((n: any) => n.type === 'chat_from_santa'), 'уведомление о сообщении пришло');
check(!notif.raw.includes(b.id) && !notif.raw.includes(b.name), 'в уведомлении нет дарителя');
await new Promise((r) => setTimeout(r, 300));
check(socketEvents.some((e) => e.startsWith('chat:message')), 'получатель получил сообщение по сокету');
check(socketEvents.every((e) => !e.includes(b.id) && !e.includes(b.name) && !e.includes(b.email)), 'в сокет-событиях получателя нет дарителя');
sock.close();

console.log('7. Статусы и прогресс');
await call('PUT', `/groups/${gid}/recipient/purchased`, b.token, { purchased: true });
await call('PUT', `/groups/${gid}/my-gift/received`, recipientOfB.token, { received: true });
const prog = (await call('GET', `/groups/${gid}`, org.token)).body.progress;
check(prog.purchased === 1 && prog.received === 1 && prog.total === 4, `прогресс: куплено ${prog.purchased}, получено ${prog.received} из ${prog.total}`);
check((await call('GET', `/groups/${gid}`, b.token)).body.progress === null, 'участник прогресс группы не видит');

console.log('7б. Благодарность Санте');
const th = await call('PUT', `/groups/${gid}/my-gift/thanks`, recipientOfB.token, { text: 'Спасибо, очень понравилось!', photo: PIXEL, thumb: PIXEL });
check(th.status === 200 && th.body.thanks.text.startsWith('Спасибо'), 'получатель отправил благодарность с фото');
const seen = await call('GET', `/groups/${gid}/recipient`, b.token);
check(seen.body.thanks?.photo === PIXEL, 'даритель видит благодарность и фото');
check(!th.raw.includes(b.id) && !th.raw.includes(b.name), 'в ответе получателю нет дарителя');
check((await call('GET', '/notifications', b.token)).body.items.some((n: any) => n.type === 'thanks_received'), 'дарителю пришло уведомление');
check((await call('GET', `/groups/${gid}/reveal/${b.id}/photo`, recipientOfB.token)).status === 409, 'фото по паре до раскрытия не отдаётся');

console.log('7г. Анонимная доставка');
{
  const ADDR = 'ул. Тестовая 7, кв. 42';
  const PHONE = '+7 701 555 44 33';
  const santaC = santaOfC;
  let r = await call('GET', `/groups/${gid}/delivery/recipient`, santaC.token);
  check(r.status === 200 && r.body.available === false, 'Санта видит, что адреса пока нет');
  await call('POST', `/groups/${gid}/delivery/recipient/ask`, santaC.token);
  const askN = await call('GET', '/notifications', c.token);
  check(askN.body.items.some((n: any) => n.type === 'delivery_requested'), 'получатель получил просьбу указать адрес');
  check(!askN.raw.includes(santaC.id) && !askN.raw.includes(santaC.name), 'в просьбе нет Санты');

  const put = await call('PUT', `/groups/${gid}/delivery/me`, c.token, { fullName: 'Chingiz C', phone: PHONE, city: 'Алматы', address: ADDR });
  check(put.status === 200, 'получатель указал адрес');
  r = await call('GET', `/groups/${gid}/delivery/recipient`, santaC.token);
  check(r.body.available === true && r.body.city === 'Алматы', 'Санта видит только город');
  check(!r.raw.includes(ADDR) && !r.raw.includes(PHONE) && !r.raw.includes('Chingiz C'), 'адреса, телефона и ФИО получателя Санта не видит');

  const ship = await call('POST', `/groups/${gid}/delivery/recipient/ship`, santaC.token, { parcel: 'M' });
  check(ship.status === 201 && /^\d{4}-\d{4}$/.test(ship.body.dropOffCode), `приложение оформило отправление, код сдачи ${ship.body.dropOffCode}`);
  check(!ship.raw.includes(ADDR) && !ship.raw.includes(PHONE) && !ship.raw.includes('Chingiz C'), 'в ответе Санте нет адреса, телефона и имени получателя');
  check(ship.body.trackingCode === undefined, 'Санта не получает трек-номер получателя');

  const inc = await call('GET', `/groups/${gid}/delivery/me`, c.token);
  const tracking: string = inc.body.incoming?.trackingCode;
  check(/^SANTA-/.test(tracking ?? ''), `получатель видит трек-номер ${tracking}`);
  check(
    [ship.body.dropOffCode, santaC.id, santaC.name].every((x) => !inc.raw.includes(x)),
    'получатель не видит ни кода сдачи, ни имени Санты',
  );
  const sentN = await call('GET', '/notifications', c.token);
  check(sentN.body.items.some((n: any) => n.type === 'shipment_sent') && !sentN.raw.includes(santaC.name), 'уведомление об отправке без имени Санты');
  check((await call('PUT', `/groups/${gid}/delivery/me`, c.token, { fullName: 'X Y', phone: PHONE, city: 'Алматы', address: 'другой адрес' })).status === 409, 'пока посылка едет, адрес не меняется');
  check((await call('GET', '/courier/shipments', b.token)).status !== 200, 'участник не может открыть консоль курьера');

  const token = process.env.COURIER_TOKEN;
  if (!token) console.log('  · COURIER_TOKEN не задан — проверки курьера пропущены');
  else {
    const courier = (method: string, path: string, body?: unknown) =>
      fetch(API + path, {
        method,
        headers: { 'x-courier-token': token, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      }).then(async (res) => ({ status: res.status, body: await res.json() }));
    check((await fetch(API + '/courier/shipments', { headers: { 'x-courier-token': 'wrong' } })).status === 401, 'с чужим токеном консоль курьера закрыта');
    const list = await courier('GET', '/courier/shipments');
    const mine = list.body.find((x: any) => x.dropOffCode === ship.body.dropOffCode);
    check(mine?.to?.address === ADDR && mine?.trackingCode === tracking, 'адрес видит только служба доставки');
    check((await courier('POST', `/courier/shipments/${ship.body.dropOffCode}/status`, { status: 'PICKED_UP' })).status === 200, 'пункт приёма принял посылку по коду сдачи');
    check((await call('GET', '/notifications', c.token)).body.items.some((n: any) => n.type === 'shipment_accepted'), 'получателю пришло «посылка принята»');
    for (const st of ['IN_TRANSIT', 'DELIVERED']) await courier('POST', `/courier/shipments/${tracking}/status`, { status: st });
    const after = (await courier('GET', '/courier/shipments')).body.find((x: any) => x.trackingCode === tracking);
    check(after.status === 'DELIVERED' && after.to === null, 'после доставки адрес в отправлении стёрт');
    check((await call('GET', `/groups/${gid}/delivery/me`, c.token)).body.incoming.status === 'DELIVERED', 'получатель видит «доставлено»');
    check((await call('GET', `/groups/${gid}/delivery/recipient`, santaC.token)).body.shipment.status === 'DELIVERED', 'Санта видит «доставлено»');
  }
}

console.log('7д. Офисный формат: коды вместо имён');
{
  const PLACE = 'Ресепшен, 3 этаж';
  const og = await call('POST', '/groups', org.token, {
    name: 'Офис smoke',
    budget: 5000,
    mode: 'OFFICE',
    place: PLACE,
    drawAt: new Date(Date.now() + 3600_000).toISOString(),
    exchangeAt: new Date(Date.now() + 7200_000).toISOString(),
  });
  check(og.status === 201 && og.body.mode === 'OFFICE' && og.body.place === PLACE, 'создана офисная группа с местом сбора');
  for (const u of [b, c]) await call('POST', `/invites/${og.body.inviteCode}/join`, u.token);
  await call('POST', `/groups/${og.body.id}/wishlist/items`, c.token, { title: 'Тёплые носки с оленями' });
  check((await call('POST', `/groups/${og.body.id}/exchange-now`, org.token)).body.error?.code === 'NOT_DRAWN', 'вручить до жеребьёвки нельзя');
  check((await call('POST', `/groups/${og.body.id}/draw`, org.token)).status === 200, 'жеребьёвка в офисной группе прошла');

  const people = [org, b, c];
  const codes = new Map<string, string>();
  for (const u of people) {
    const r = await call('GET', `/groups/${og.body.id}/recipient`, u.token);
    check(r.body.receiver === null && /^[A-Z]{2}-\d{2}$/.test(r.body.pickupCode) && r.body.place === PLACE, `${u.name}: вместо имени получателя — код ${r.body.pickupCode}`);
    const others = people.filter((x) => x !== u);
    check(others.every((x) => !r.raw.includes(x.id) && !r.raw.includes(`"${x.name}"`)), `${u.name}: в ответе нет ни id, ни имени получателя`);
    codes.set(u.id, r.body.pickupCode);
    if (r.raw.includes('Тёплые носки')) check(true, `${u.name} видит вишлист получателя без имени`);
  }
  check(new Set(codes.values()).size === 3, 'у каждой коробки свой код');
  check((await call('GET', `/groups/${og.body.id}/delivery/recipient`, b.token)).status === 409, 'доставка в офисном формате отключена');

  const before = await call('GET', `/groups/${og.body.id}/my-gift`, c.token);
  check(before.body.pickupCode === null, 'до таймера получатель свой код не видит');
  const detail = await call('GET', `/groups/${og.body.id}`, org.token);
  check([...codes.values()].every((code) => !detail.raw.includes(code)), 'организатор кодов не видит');
  check(detail.body.members.every((m: any) => m.hasWishlist === null), 'после жеребьёвки не видно, у кого заполнен вишлист');

  check(detail.body.canExchangeNow === true, 'организатору доступна кнопка «Вручить подарки сейчас»');
  check((await call('GET', `/groups/${og.body.id}`, b.token)).body.canExchangeNow === false, 'участнику кнопка вручения недоступна');
  check((await call('POST', `/groups/${og.body.id}/exchange-now`, b.token)).status === 403, 'участник не может запустить вручение');
  const ex = await call('POST', `/groups/${og.body.id}/exchange-now`, org.token);
  check(ex.status === 200, 'организатор вручил подарки вручную');
  const after = await call('GET', `/groups/${og.body.id}/my-gift`, c.token);
  const expected = [...codes.entries()].find(([giver]) => giver !== c.id && after.body.pickupCode === codes.get(giver));
  check(Boolean(expected) && after.body.place === PLACE, `после таймера получатель видит код своей коробки ${after.body.pickupCode}`);
  const codeNotes = (await call('GET', '/notifications', c.token)).body.items.filter((n: any) => n.type === 'pickup_code_place' && n.data.code === after.body.pickupCode);
  check(codeNotes.length === 1, 'уведомление с кодом пришло сразу после ручного вручения');
  const afterDetail = await call('GET', `/groups/${og.body.id}`, org.token);
  check(afterDetail.body.canExchangeNow === false && afterDetail.body.canReveal === true, 'после вручения кнопка исчезла и стало доступно раскрытие');
  await call('POST', `/groups/${og.body.id}/exchange-now`, org.token);
  const again = (await call('GET', '/notifications', c.token)).body.items.filter((n: any) => n.type === 'pickup_code_place');
  check(again.length === 1, 'повторное нажатие не рассылает коды второй раз');
}

console.log('7в. Сканирование всех ответов API до раскрытия');
const leakKeys = ['"giverId"', '"receiverId"', '"fromGiver"', '"assignmentId"', '"passwordHash"', '"telegramChatId"'];
const leaky = responsesBeforeReveal.filter((r) => leakKeys.some((k) => r.includes(k)));
check(leaky.length === 0, `${responsesBeforeReveal.length} ответов: ни в одном нет служебных полей пар и секретов`);
revealStarted = true;

console.log('8. Раскрытие');
check((await call('POST', `/groups/${gid}/reveal`, org.token)).body.error?.code === 'TOO_EARLY', 'раньше даты вручения раскрыть нельзя');
await call('PATCH', `/groups/${gid}`, org.token, { exchangeAt: new Date(Date.now() - 1000).toISOString() });
check((await call('POST', `/groups/${gid}/reveal`, org.token)).status === 200, 'организатор раскрыл пары');
const revealed = await call('GET', `/groups/${gid}/reveal`, d.token);
check(revealed.body.length === 4, 'после раскрытия все видят пары');
const withThanks = revealed.body.find((p: any) => p.giver.id === b.id);
check(withThanks?.thanks?.text && withThanks.thanks.hasPhoto && !('photo' in withThanks.thanks), 'на раскрытии — текст и превью, без тяжёлого фото');
check((await call('GET', `/groups/${gid}/reveal/${b.id}/photo`, d.token)).body.photo === PIXEL, 'полное фото отдаётся после раскрытия');
check((await call('GET', `/groups/${gid}/delivery/me`, c.token)).body.profile === null, 'после раскрытия адрес доставки получателя стёрт');

console.log('9. Удаление аккаунта');
check((await call('DELETE', '/me', d.token)).status === 204, 'аккаунт удалён');
check((await call('GET', '/me', d.token)).status === 401, 'старый токен больше не работает');

console.log('10. Удаление аккаунта после жеребьёвки не раскрывает Санту');
{
  const [p1, p2, p3, p4] = await Promise.all(['Org2', 'Alma', 'Berik', 'Saule'].map(register));
  const g2 = await call('POST', '/groups', p1.token, {
    name: 'Удаление',
    budget: 1000,
    drawAt: new Date(Date.now() + hour).toISOString(),
    exchangeAt: new Date(Date.now() + 2 * hour).toISOString(),
  });
  for (const u of [p2, p3, p4]) await call('POST', `/invites/${g2.body.inviteCode}/join`, u.token);
  await call('POST', `/groups/${g2.body.id}/draw`, p1.token);
  const ppl = [p1, p2, p3, p4];
  const giverOf = async (target: U) => {
    for (const u of ppl) if ((await call('GET', `/groups/${g2.body.id}/recipient`, u.token)).body.receiver.id === target.id) return u;
    throw new Error('no santa');
  };
  const santa = await giverOf(p2);
  await call('POST', `/groups/${g2.body.id}/chat/recipient`, santa.token, { text: 'Привет от Санты' });
  check((await call('DELETE', '/me', santa.token)).status === 204, 'Санта удалил аккаунт');
  check((await call('POST', '/auth/login', undefined, { email: santa.email, password: 'secret123' })).status === 401, 'войти в удалённый аккаунт нельзя');
  const gift = await call('GET', `/groups/${g2.body.id}/my-gift`, p2.token);
  check(gift.status === 200, 'у получателя «Мой подарок» работает как прежде');
  const chat2 = await call('GET', `/groups/${g2.body.id}/chat/santa`, p2.token);
  check(chat2.status === 200 && chat2.body.messages.length === 1, 'переписка с Сантой на месте');
  const viewer = ppl.find((u) => u !== santa && u !== p2)!;
  const g2d = await call('GET', `/groups/${g2.body.id}`, viewer.token);
  check(g2d.body.members.length === 4 && g2d.body.members.filter((m: any) => m.deleted).length === 1, 'в группе по-прежнему 4 участника, один — «удалённый»');
  check(!g2d.raw.includes(santa.email) && !g2d.raw.includes(`"${santa.name}"`), 'имя и почта удалённого стёрты');
  if (santa !== p1) {
    check((await call('DELETE', '/me', p1.token)).status === 204, 'организатор удалил аккаунт');
    const after = await call('GET', `/groups/${g2.body.id}`, p2.token);
    check(after.status === 200 && after.body.organizer.id !== p1.id, 'роль организатора передана, группа жива');
  }
}

console.log(failures ? `\n❌ Провалено проверок: ${failures}` : '\n✅ Все проверки пройдены');
process.exit(failures ? 1 : 0);
