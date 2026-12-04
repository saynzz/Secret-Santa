import i18n from '../i18n';

const localeTag = () => ({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' })[i18n.language] ?? 'ru-RU';

const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

export const formatDate = (iso: string, withTime = true) => {
  const d = new Date(iso);
  if (i18n.language === 'kk') {
    const month = withTime ? KK_MONTHS[d.getMonth()] : KK_MONTHS[d.getMonth()].slice(0, 3);
    const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return withTime ? `${d.getDate()} ${month}, ${time}` : `${d.getDate()} ${month}`;
  }
  return d.toLocaleString(
    localeTag(),
    withTime ? { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' },
  );
};

export const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat(i18n.language === 'kk' ? 'ru-RU' : localeTag(), {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);

export const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();

export const avatarUrl = (u: { avatarUrl: string | null }) => (u.avatarUrl?.startsWith('data:image/') ? u.avatarUrl : null);

export const safeHttpUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`;
