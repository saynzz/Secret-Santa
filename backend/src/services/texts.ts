export type Locale = 'ru' | 'kk' | 'en';
type Vars = Record<string, string | number>;

const T: Record<string, Record<Locale, string>> = {
  draw_done: {
    ru: '🎁 Жеребьёвка в группе «{group}» прошла! Узнай, кому ты даришь подарок.',
    kk: '🎁 «{group}» тобында жеребе тартылды! Кімге сыйлық беретініңді біл.',
    en: '🎁 The draw in “{group}” is done! Find out who you are gifting.',
  },
  draw_failed: {
    ru: '⚠️ Автоматическая жеребьёвка в группе «{group}» не прошла: {reason}',
    kk: '⚠️ «{group}» тобында автоматты жеребе өтпеді: {reason}',
    en: '⚠️ Automatic draw in “{group}” failed: {reason}',
  },
  chat_from_santa: {
    ru: '💬 Тайный Санта написал тебе в группе «{group}»',
    kk: '💬 Құпия Аяз Ата саған «{group}» тобында жазды',
    en: '💬 Your Secret Santa sent you a message in “{group}”',
  },
  chat_from_recipient: {
    ru: '💬 Твой получатель ответил в группе «{group}»',
    kk: '💬 Сыйлық алушың «{group}» тобында жауап берді',
    en: '💬 Your giftee replied in “{group}”',
  },
  exchange_soon: {
    ru: '⏰ До вручения подарков в группе «{group}» осталось дней: {days}. Подарок уже куплен?',
    kk: '⏰ «{group}» тобында сыйлық беруге {days} күн қалды. Сыйлық сатып алынды ма?',
    en: '⏰ {days} day(s) left until the gift exchange in “{group}”. Got your gift yet?',
  },
  progress: {
    ru: '✅ Группа «{group}»: получено подарков {received} из {total}',
    kk: '✅ «{group}» тобы: {total} сыйлықтың {received} алынды',
    en: '✅ “{group}”: {received} of {total} gifts received',
  },
  revealed: {
    ru: '🎅 В группе «{group}» раскрыли, кто кому дарил!',
    kk: '🎅 «{group}» тобында кім кімге сыйлық бергені ашылды!',
    en: '🎅 “{group}” revealed who gifted whom!',
  },
  thanks_received: {
    ru: '💌 Твой получатель в группе «{group}» прислал благодарность за подарок!',
    kk: '💌 «{group}» тобындағы сыйлық алушың алғыс айтты!',
    en: '💌 Your giftee in “{group}” sent you a thank-you!',
  },
  delivery_requested: {
    ru: '📦 Твой Тайный Санта в группе «{group}» хочет отправить подарок. Укажи адрес доставки — Санта его не увидит.',
    kk: '📦 «{group}» тобындағы Аяз Атаң саған сыйлық жібергісі келеді. Жеткізу мекенжайыңды көрсет — Аяз Ата оны көрмейді.',
    en: '📦 Your Secret Santa in “{group}” wants to ship your gift. Add a delivery address — Santa won’t see it.',
  },
  shipment_sent: {
    ru: '🚚 Тайный Санта оформил для тебя посылку в группе «{group}». Трек-номер: {code}',
    kk: '🚚 «{group}» тобында Аяз Ата саған сәлемдеме рәсімдеді. Трек-нөмір: {code}',
    en: '🚚 Your Secret Santa in “{group}” booked a parcel for you. Tracking: {code}',
  },
  shipment_accepted: {
    ru: '📦 Посылка {code} принята службой доставки и едет к тебе.',
    kk: '📦 {code} сәлемдемесін жеткізу қызметі қабылдады, ол саған келе жатыр.',
    en: '📦 Parcel {code} was accepted by the carrier and is on its way to you.',
  },
  pickup_code: {
    ru: '🎁 Время подарков в группе «{group}»! Твой подарок подписан кодом {code} — найди коробку с этим кодом.',
    kk: '🎁 «{group}» тобында сыйлық уақыты! Сыйлығыңның коды: {code}. Осы коды бар қорапты тап.',
    en: '🎁 Gift time in “{group}”! Your gift is labelled {code} — look for the box with this code.',
  },
  pickup_code_place: {
    ru: '🎁 Время подарков в группе «{group}»! Твой подарок подписан кодом {code}. Он ждёт тебя здесь: {place}.',
    kk: '🎁 «{group}» тобында сыйлық уақыты! Сыйлығыңның коды: {code}. Ол сені мына жерде күтеді: {place}.',
    en: '🎁 Gift time in “{group}”! Your gift is labelled {code}. It is waiting for you here: {place}.',
  },
  shipment_delivered: {
    ru: '🎁 Посылка {code} доставлена! Отметь получение и поблагодари Санту.',
    kk: '🎁 {code} сәлемдемесі жеткізілді! Алғаныңды белгілеп, Аяз Атаға алғыс айт.',
    en: '🎁 Parcel {code} was delivered! Mark it received and thank your Santa.',
  },
  shipment_delivered_giver: {
    ru: '✅ Твой подарок в группе «{group}» доставлен получателю ({code}).',
    kk: '✅ «{group}» тобындағы сыйлығың алушыға жеткізілді ({code}).',
    en: '✅ Your gift in “{group}” was delivered ({code}).',
  },
  shipment_cancelled: {
    ru: '↩️ Отправка подарка {code} в группе «{group}» отменена.',
    kk: '↩️ «{group}» тобындағы {code} жөнелтілімі тоқтатылды.',
    en: '↩️ Shipment {code} in “{group}” was cancelled.',
  },
  open_button: { ru: 'Открыть', kk: 'Ашу', en: 'Open' },
  tg_linked: {
    ru: 'Готово, {name}! Telegram подключён. Буду присылать сюда жеребьёвку, сообщения из анонимного чата, коды подарков и напоминания 🎅',
    kk: 'Дайын, {name}! Telegram қосылды. Жеребе, анонимді чат хабарламалары, сыйлық кодтары мен еске салғыштарды осында жіберемін 🎅',
    en: 'Done, {name}! Telegram is connected. I will send the draw, anonymous chat messages, gift codes and reminders here 🎅',
  },
  member_joined: {
    ru: '👋 {name} вступил(а) в «{group}». Участников: {count}',
    kk: '👋 {name} «{group}» тобына қосылды. Қатысушылар: {count}',
    en: '👋 {name} joined “{group}”. Members: {count}',
  },
  tg_open_site: { ru: '🎄 Открыть Тайного Санту', kk: '🎄 Құпия Аяз Атаны ашу', en: '🎄 Open Secret Santa' },
  tg_login_ok: {
    ru: '✅ Вход подтверждён! Вернитесь в браузер — вы уже внутри. Уведомления будут приходить сюда.',
    kk: '✅ Кіру расталды! Браузерге оралыңыз — сіз кірдіңіз. Хабарламалар осында келеді.',
    en: '✅ Sign-in confirmed! Go back to the browser — you are in. Notifications will arrive here.',
  },
  tg_login_expired: {
    ru: 'Ссылка для входа устарела. Нажмите «Войти через Telegram» на сайте ещё раз.',
    kk: 'Кіру сілтемесінің мерзімі өтті. Сайтта «Telegram арқылы кіру» батырмасын қайта басыңыз.',
    en: 'This sign-in link has expired. Press “Sign in with Telegram” on the website again.',
  },
  tg_welcome: {
    ru: 'Привет! Я бот «Тайного Санты» 🎅\n\nВойдите на сайт через Telegram или подключите бота в профиле — и я буду сообщать о жеребьёвке, сообщениях от Санты и дне вручения подарков.',
    kk: 'Сәлем! Мен «Құпия Аяз Ата» ботымын 🎅\n\nСайтқа Telegram арқылы кіріңіз немесе профильде ботты қосыңыз — жеребе, Аяз Ата хабарламалары және сыйлық күні туралы хабарлаймын.',
    en: 'Hi! I am the Secret Santa bot 🎅\n\nSign in on the website with Telegram or connect me in your profile, and I will tell you about the draw, messages from your Santa and the gift exchange day.',
  },
  tg_welcome_back: {
    ru: 'С возвращением, {name}! Аккаунт подключён. /groups — ваши группы и ближайшие даты.',
    kk: 'Қайта оралуыңызбен, {name}! Аккаунт қосулы. /groups — топтарыңыз бен жақын күндер.',
    en: 'Welcome back, {name}! Your account is connected. /groups shows your groups and upcoming dates.',
  },
  tg_need_link: {
    ru: 'Этот Telegram пока не связан с аккаунтом. Откройте профиль на сайте и нажмите «Подключить Telegram».',
    kk: 'Бұл Telegram әлі аккаунтқа қосылмаған. Сайттағы профильді ашып, «Telegram қосу» батырмасын басыңыз.',
    en: 'This Telegram is not linked to an account yet. Open your profile on the website and press “Connect Telegram”.',
  },
  tg_groups_title: { ru: 'Ваши группы:', kk: 'Сіздің топтарыңыз:', en: 'Your groups:' },
  tg_groups_empty: {
    ru: 'Вы пока не состоите ни в одной группе. Создайте свою или вступите по ссылке-приглашению.',
    kk: 'Сіз әлі ешбір топта жоқсыз. Өз тобыңызды құрыңыз немесе шақыру сілтемесі арқылы кіріңіз.',
    en: 'You are not in any group yet. Create one or join with an invite link.',
  },
  tg_group_draw: { ru: '🎲 Жеребьёвка: {date}', kk: '🎲 Жеребе: {date}', en: '🎲 Draw: {date}' },
  tg_group_exchange: { ru: '🎁 Вручение подарков: {date}', kk: '🎁 Сыйлық беру: {date}', en: '🎁 Gift exchange: {date}' },
  tg_group_revealed: { ru: '✨ Санты раскрыты', kk: '✨ Аяз Аталар ашылды', en: '✨ Santas revealed' },
  tg_help: {
    ru: 'Что я умею:\n/groups — ваши группы и ближайшие даты\n/support — написать в поддержку\n/stop — отключить уведомления\n\nВсё остальное — на сайте.',
    kk: 'Мен не істей аламын:\n/groups — топтарыңыз бен жақын күндер\n/support — қолдау қызметіне жазу\n/stop — хабарламаларды өшіру\n\nҚалғаны — сайтта.',
    en: 'What I can do:\n/groups — your groups and upcoming dates\n/support — contact support\n/stop — turn off notifications\n\nEverything else is on the website.',
  },
  tg_support_intro: {
    ru: 'Поддержка «Тайного Санты» 🎅\n\nОпишите проблему одним сообщением, можно приложить скриншот. Команда ответит прямо в этом чате.',
    kk: '«Құпия Аяз Ата» қолдау қызметі 🎅\n\nМәселені бір хабарламамен сипаттаңыз, скриншот қосуға болады. Команда осы чатта жауап береді.',
    en: 'Secret Santa support 🎅\n\nDescribe the problem in one message, a screenshot is welcome. The team will reply right in this chat.',
  },
  tg_support_off: {
    ru: 'Поддержка через бота пока не подключена. Загляните в раздел «Помощь» на сайте.',
    kk: 'Бот арқылы қолдау әзірге қосылмаған. Сайттағы «Көмек» бөлімін қараңыз.',
    en: 'Support via the bot is not set up yet. Check the Help section on the website.',
  },
  tg_support_received: {
    ru: '✅ Вопрос передан команде. Ответ придёт сюда, обычно в течение дня.',
    kk: '✅ Сұрақ командаға жіберілді. Жауап осында келеді, әдетте бір күн ішінде.',
    en: '✅ Your question has been passed to the team. The answer will arrive here, usually within a day.',
  },
  tg_support_answer: { ru: '💬 Ответ поддержки:', kk: '💬 Қолдау қызметінің жауабы:', en: '💬 Support reply:' },
  tg_cmd_support: { ru: 'Написать в поддержку', kk: 'Қолдау қызметіне жазу', en: 'Contact support' },
  tg_cmd_groups: { ru: 'Мои группы и даты', kk: 'Топтарым мен күндер', en: 'My groups and dates' },
  tg_cmd_help: { ru: 'Что умеет бот', kk: 'Бот не істей алады', en: 'What the bot can do' },
  tg_cmd_stop: { ru: 'Отключить уведомления', kk: 'Хабарламаларды өшіру', en: 'Turn off notifications' },
  tg_short_description: {
    ru: 'Уведомления «Тайного Санты»: жеребьёвка, анонимный чат, коды подарков 🎅',
    kk: '«Құпия Аяз Ата» хабарламалары: жеребе, анонимді чат, сыйлық кодтары 🎅',
    en: 'Secret Santa notifications: the draw, anonymous chat, gift codes 🎅',
  },
  tg_description: {
    ru: 'Бот веб-приложения «Тайный Санта». Через него можно войти на сайт и получать уведомления: результат жеребьёвки, сообщения из анонимного чата, код подарка и напоминание о дне вручения.',
    kk: '«Құпия Аяз Ата» веб-қосымшасының боты. Ол арқылы сайтқа кіріп, хабарламалар алуға болады: жеребе нәтижесі, анонимді чат хабарламалары, сыйлық коды және сыйлық беру күні туралы еске салғыш.',
    en: 'The Secret Santa web app bot. Use it to sign in and get notifications: draw results, anonymous chat messages, your gift code and an exchange day reminder.',
  },
  tg_unknown_code: {
    ru: 'Ссылка устарела. Откройте профиль на сайте и нажмите «Подключить Telegram» ещё раз.',
    kk: 'Сілтеменің мерзімі өтті. Сайттағы профильді ашып, «Telegram қосу» батырмасын қайта басыңыз.',
    en: 'This link has expired. Open your profile on the website and press “Connect Telegram” again.',
  },
  tg_unlinked: {
    ru: 'Уведомления отключены. Подключить снова можно в профиле на сайте.',
    kk: 'Хабарламалар өшірілді. Қайта қосу үшін сайттағы профильге кіріңіз.',
    en: 'Notifications are off. You can reconnect from your profile on the website.',
  },
};

export function t(key: string, locale: string, vars: Vars = {}): string {
  const entry = T[key];
  if (!entry) return key;
  const loc = (['ru', 'kk', 'en'].includes(locale) ? locale : 'ru') as Locale;
  return entry[loc].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
