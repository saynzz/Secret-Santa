# API — контракт фронта и бэка

Базовый путь: `/api`. В dev фронт ходит через прокси Vite, поэтому достаточно относительных путей.
Готовые типизированные функции для всех эндпоинтов: `frontend/src/api/endpoints.ts`, типы ответов: `frontend/src/api/types.ts`.

Все объекты людей (`PublicUser`) имеют вид `{ id, name, avatarUrl, deleted }`.

**Авторизация:** заголовок `Authorization: Bearer <token>`. Токен выдают `/auth/register` и `/auth/login`, живёт 30 дней.

**Ошибки** всегда в одном формате:

```json
{ "error": { "code": "DRAW_IMPOSSIBLE", "message": "Текст для показа пользователю", "details": {} } }
```

`message` можно показывать как есть. По `code` удобно ветвить логику.

| HTTP | Типичные `code` |
|---|---|
| 400 | `VALIDATION_ERROR` (в `details` ошибки по полям), `DRAW_IMPOSSIBLE`, `DRAW_TOO_FEW`, `SAME_USER`, `NOT_MEMBERS`, `ORGANIZER_CANNOT_LEAVE`, `TELEGRAM_DISABLED` |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`: действие только для организатора |
| 404 | `NOT_FOUND`: в том числе чужая группа (не подтверждаем, что она существует) |
| 409 | `EMAIL_TAKEN`, `ALREADY_DRAWN`, `NOT_DRAWN`, `TOO_EARLY`, `NOT_REVEALED`, `WRONG_STATUS` |
| 429 | `RATE_LIMIT`: больше 20 попыток входа или регистрации в минуту |

---

## Аккаунт

| Метод | Путь | Тело → Ответ |
|---|---|---|
| POST | `/auth/register` | `{ email, password (≥6), name, locale? }` → `{ token, user: Me }` |
| POST | `/auth/login` | `{ email, password }` → `{ token, user: Me }` |
| GET | `/me` | → `Me` |
| PATCH | `/me` | `{ name?, avatarUrl?, locale? }` → `Me`. `avatarUrl` — только загруженная картинка `data:image/jpeg;base64,…` до 200 КБ (фронт сжимает в `lib/image.ts`); внешние ссылки запрещены — см. docs/ANONYMITY.md |
| DELETE | `/me` | → 204. Если человек не в жеребьёвке — удаляется полностью. Если уже в жеребьёвке — персональные данные стираются, место в цепочке пар остаётся («Удалённый участник», `deleted: true`), роль организатора передаётся |
| POST | `/me/telegram/link` | → `{ url }`: ссылка `t.me/<bot>?start=<code>`, открыть в новой вкладке |
| DELETE | `/me/telegram` | → 204, отвязать Telegram |

`Me = { id, email, name, avatarUrl, locale: 'ru'|'kk'|'en', telegramLinked, createdAt }`

## Группы

| Метод | Путь | Кто | Тело → Ответ |
|---|---|---|---|
| GET | `/groups` | я | → `GroupSummary[]` |
| POST | `/groups` | любой | `{ name, budget, currency?, drawAt, exchangeAt }` (даты в ISO) → `GroupSummary + inviteCode` |
| GET | `/groups/:id` | участник | → `GroupDetail` (см. ниже) |
| PATCH | `/groups/:id` | организатор | любые поля из создания → `GroupSummary`. После жеребьёвки `drawAt` менять нельзя |
| DELETE | `/groups/:id` | организатор | → 204 |
| POST | `/groups/:id/leave` | участник | → 204, только до жеребьёвки |
| DELETE | `/groups/:id/members/:userId` | организатор | → 204, только до жеребьёвки |
| POST | `/groups/:id/invite-code` | организатор | → `{ inviteCode }` (новый код, старый перестаёт работать) |

`GroupDetail` дополнительно содержит:
- `inviteCode`, `organizer`, `members[] = { id, name, avatarUrl, role, hasWishlist }`;
- `progress = { total, purchased, received } | null`: только организатору и только после жеребьёвки;
- `chatUnread = { recipient, santa } | null`: непрочитанные в двух моих чатах;
- `lastDrawError`: текст ошибки автожеребьёвки (только организатору);
- `canReveal`: показывать ли организатору кнопку «Раскрыть».

Статусы группы: `OPEN` (набор) → `DRAWN` (жеребьёвка прошла) → `REVEALED` (пары раскрыты).

## Приглашения

Ссылка-приглашение на фронте: `/join/<code>`.

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/invites/:code` | превью: `{ groupId, name, budget, currency, drawAt, exchangeAt, status, organizer, membersCount, alreadyMember }` |
| POST | `/invites/:code/join` | `{ groupId }`. После жеребьёвки вернёт 409 |

## Вишлист (свой)

| Метод | Путь | Тело → Ответ |
|---|---|---|
| GET | `/groups/:id/wishlist` | → `{ items[], dontGift, sizes }` |
| PUT | `/groups/:id/wishlist` | `{ dontGift?, sizes? }` → то же |
| POST | `/groups/:id/wishlist/items` | `{ title, comment?, url?, imageUrl?, price?, currency? }` → `WishlistItem` |
| PATCH | `/groups/:id/wishlist/items/:itemId` | частичное → `WishlistItem` |
| DELETE | `/groups/:id/wishlist/items/:itemId` | → 204 |

Чужие вишлисты напрямую не отдаются: вишлист получателя доступен только в `/recipient`.

### Товар по ссылке

`POST /link-preview` `{ url }` → `{ url, title, imageUrl, price, currency, siteName }`. Лимит 20 запросов в минуту.

Если не получилось — `422 LINK_PREVIEW_FAILED`, тогда пользователь заполняет поля вручную.

Источники данных по порядку:
1. Wildberries: JSON карточки товара.
2. Kaspi, Ozon и другие магазины: разметка schema.org/Product в HTML страницы.
3. OpenGraph-теги и `<title>`.

Защита от SSRF:
- запросы идут только на публичные адреса (проверяются все IP хоста);
- только стандартные порты;
- каждый редирект проверяется заново;
- ответ ограничен 1,5 МБ и 7 секундами.

## Исключения и жеребьёвка (организатор)

| Метод | Путь | Тело → Ответ |
|---|---|---|
| GET | `/groups/:id/exclusions` | → `[{ id, userA, userB }]` |
| POST | `/groups/:id/exclusions` | `{ userAId, userBId }` → `{ id }`. Исключение симметричное |
| DELETE | `/groups/:id/exclusions/:exclusionId` | → 204 |
| POST | `/groups/:id/draw/check` | проверка без сохранения → `{ ok, participants }` или 400 |
| POST | `/groups/:id/draw` | провести → `{ ok, participants }` или 400/409 |

Если жеребьёвка невозможна: `400 DRAW_IMPOSSIBLE`, в `message` понятная причина, в `details` лежат `{ blockedGivers: PublicUser[], availableReceivers: PublicUser[] }`. По ним можно подсветить людей в UI.

Автожеребьёвка: сервер раз в минуту проводит её для групп, у которых наступил `drawAt`. Если не получилось, организатор получает уведомление и видит `lastDrawError`. После любого изменения состава или исключений сервер попробует снова.

## После жеребьёвки

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/groups/:id/recipient` | кому дарю я: `{ receiver, wishlist, purchased, received }` |
| PUT | `/groups/:id/recipient/purchased` | `{ purchased: boolean }` |
| GET | `/groups/:id/my-gift` | подарок мне: `{ purchased, received }` (без дарителя) |
| PUT | `/groups/:id/my-gift/received` | `{ received: boolean }` |
| PUT | `/groups/:id/my-gift/thanks` | благодарность Санте: `{ text, photo?, thumb? }` (data URL; фото до 600 КБ, превью до 40 КБ; `photo: null` — убрать фото). Заодно отмечает подарок полученным, Санте уходит уведомление `thanks_received` |

`/recipient` и `/my-gift` дополнительно содержат `thanks: { text, photo, at } | null`. В `/recipient` это благодарность от моего получателя, в `/my-gift` — моя благодарность Санте.

### ИИ-подсказка подарка

`POST /groups/:id/recipient/gift-ideas`. Доступно только дарителю для своего получателя, лимит 10 запросов в минуту.

Тело: `{ hint?: string, useChat?: boolean = true }`, где:
- `hint` — что даритель знает о получателе;
- `useChat` — учесть сообщения получателя из анонимного чата.

Ответ: `{ ideas: [{ title, why, approxPrice | null, searchQuery }], source: 'ai' | 'fallback' }`.

- `source: 'fallback'` означает, что ИИ не настроен или не ответил. Тогда сервер отдаёт базовые идеи: из вишлиста и по категории бюджета. Ошибкой это не считается, кнопка работает всегда.
- По `searchQuery` фронт строит ссылки поиска на Kaspi, Wildberries и Ozon.
- В ИИ не уходят имя, email или id получателя: только вишлист, бюджет, запреты, размеры, подсказка дарителя и текст из чата.

## Анонимная доставка

Даритель отправляет подарок, не зная адреса получателя. Адрес и телефон хранятся зашифрованными (AES-256-GCM), в открытом виде лежит только город.

| Метод | Путь | Кто | Тело → Ответ |
|---|---|---|---|
| GET | `/groups/:id/delivery/me` | любой участник | → `{ profile: { fullName, phone, city, address, comment } \| null, incoming: Shipment \| null }`. Адрес расшифровывается только для его владельца |
| PUT | `/groups/:id/delivery/me` | любой участник | `{ fullName, phone, city, address, comment? }`. Пока посылка в пути — 409 `SHIPMENT_ACTIVE` |
| DELETE | `/groups/:id/delivery/me` | любой участник | → 204 |
| GET | `/groups/:id/delivery/recipient` | Санта | → `{ available, city, shipment }`. **Только город**, без адреса и телефона |
| POST | `/groups/:id/delivery/recipient/ask` | Санта | попросить получателя указать адрес. Уведомление `delivery_requested` без имени, не чаще раза в час |
| POST | `/groups/:id/delivery/recipient/ship` | Санта | `{ from: { fullName, phone, city, address, comment? }, parcel: 'S'\|'M'\|'L' }` → `Shipment` (201). Без адреса получателя — 409 `NO_ADDRESS` |
| POST | `/groups/:id/delivery/recipient/cancel` | Санта | только пока курьер не забрал |

`Shipment = { trackingCode, status, parcel, createdAt, updatedAt }`, где `status` — `REQUESTED → PICKED_UP → IN_TRANSIT → DELIVERED` или `CANCELLED`. В `Shipment` нет ни адресов, ни города отправителя.

### Курьерская служба (демо-провайдер)

Авторизация — заголовок `x-courier-token: <COURIER_TOKEN>`. Если `COURIER_TOKEN` пуст, эндпоинты отвечают 404. Страница консоли — `/courier`.

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/courier/shipments` | `[{ ...Shipment, from: Address \| null, to: Address \| null }]` — единственное место, где видны оба адреса |
| POST | `/courier/shipments/:code/status` | `{ status: 'PICKED_UP' \| 'IN_TRANSIT' \| 'DELIVERED' \| 'CANCELLED' }`. После `DELIVERED` или `CANCELLED` адреса стираются |

Чтобы подключить настоящую службу (Яндекс Доставка, CDEK, Kazpost), нужно реализовать интерфейс `DeliveryProvider` в `services/delivery/provider.ts`. Адреса тогда уходят в API службы прямо с сервера, а статусы приходят вебхуком.

## Анонимный чат

`:side`:
- `recipient` — я даритель и пишу получателю;
- `santa` — я получатель и пишу своему Санте.

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/groups/:id/chat/:side?before=<ISO>&limit=50` | `{ messages: ChatMessage[], hasMore }`, от старых к новым |
| POST | `/groups/:id/chat/:side` | `{ text }` → `ChatMessage` |
| POST | `/groups/:id/chat/:side/read` | отметить сообщения собеседника прочитанными |

`ChatMessage = { id, mine, text, createdAt, read }`. Автора сообщения в API нет вообще, его нет даже в БД.

## Раскрытие

| Метод | Путь | Кто | Ответ |
|---|---|---|---|
| POST | `/groups/:id/reveal` | организатор, не раньше `exchangeAt` | `{ ok }` |
| GET | `/groups/:id/reveal` | участник, только после раскрытия | `[{ giver, receiver, purchased, received, thanks: { text, thumb, hasPhoto } \| null }]` |
| GET | `/groups/:id/reveal/:giverId/photo` | участник, только после раскрытия | `{ photo }` — полное фото из благодарности |

## Уведомления

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/notifications?limit=30` | `{ items: AppNotification[], unread }` |
| POST | `/notifications/read-all` | `{ ok }` |
| POST | `/notifications/:id/read` | `{ ok }` |

`AppNotification = { id, type, groupId, data, read, createdAt }`, где `type` принимает значения `draw_done`, `draw_failed`, `chat_from_santa`, `chat_from_recipient`, `exchange_soon`, `progress`, `revealed`, `thanks_received`, `delivery_requested`, `shipment_sent`, `shipment_delivered`, `shipment_delivered_giver`, `shipment_cancelled`. Текст собирается на фронте: `t('notifications.' + type, data)`.

## Realtime (Socket.IO)

Подключение: `io(API_URL, { auth: { token } })`, уже сделано в `frontend/src/lib/auth.tsx`.

| Событие | Данные | Что делать |
|---|---|---|
| `chat:message` | `{ groupId, side, message }` | обновить чат `['chat', groupId, side]` |
| `notification` | `AppNotification` | обновить колокольчик |
| `group:updated` | `{ groupId }` | перезапросить группу |

Сейчас фронт просто инвалидирует кэш react-query по этим событиям, поэтому страницы обновляются сами.
