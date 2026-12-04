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
    kk: '⏰ «{group}» тобында сыйлық беруге {days} күн қалды. Сыйлық алынды ма?',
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
    kk: '📦 «{group}» тобындағы Аяз Атаң сыйлық жібергісі келеді. Жеткізу мекенжайын көрсет — Аяз Ата оны көрмейді.',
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
    kk: '🎁 «{group}» тобында сыйлық уақыты! Сыйлығыңда {code} коды жазылған — осы коды бар қорапты тап.',
    en: '🎁 Gift time in “{group}”! Your gift is labelled {code} — look for the box with this code.',
  },
  pickup_code_place: {
    ru: '🎁 Время подарков в группе «{group}»! Твой подарок подписан кодом {code}. Он ждёт тебя здесь: {place}.',
    kk: '🎁 «{group}» тобында сыйлық уақыты! Сыйлығыңда {code} коды жазылған. Ол сені мына жерде күтеді: {place}.',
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
    kk: '↩️ «{group}» тобындағы {code} жіберілімі тоқтатылды.',
    en: '↩️ Shipment {code} in “{group}” was cancelled.',
  },
  open_button: { ru: 'Открыть', kk: 'Ашу', en: 'Open' },
  tg_linked: {
    ru: 'Готово! Буду сообщать о жеребьёвке, сообщениях от Санты и дате вручения 🎅',
    kk: 'Дайын! Жеребе, Аяз Ата хабарламалары және сыйлық күні туралы хабарлаймын 🎅',
    en: 'Done! I will notify you about the draw, Santa messages and the exchange date 🎅',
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
