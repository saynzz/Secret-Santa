import { ChevronDown, LifeBuoy, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Aurora } from '../components/festive/Aurora';
import { Snowfall } from '../components/festive/Snowfall';
import { LogoStar } from '../components/Layout';
import { useAuthOptions } from '../components/TelegramLogin';
import { useAuth } from '../lib/auth';

const QUESTIONS = ['join', 'noName', 'whoSees', 'drawFails', 'address', 'telegram', 'wishlist', 'leave'];

export function HelpPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: options } = useAuthOptions();
  const home = user ? '/' : '/welcome';

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <Snowfall />
      <Aurora />

      <div className="relative z-10 mx-auto w-full max-w-2xl px-5 pt-14 pb-12">
        <Link to={home} className="mb-8 inline-flex items-center gap-2.5 text-white">
          <LogoStar />
          <span className="font-display text-[1.25rem] leading-none font-semibold">{t('app.title')}</span>
        </Link>

        <div className="mb-6 flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-candle/15 text-candle ring-1 ring-candle/30" aria-hidden>
            <LifeBuoy size={24} />
          </span>
          <div>
            <h1 className="page-title">{t('help.title')}</h1>
            <p className="page-sub">{t('help.subtitle')}</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {QUESTIONS.map((q) => (
            <details key={q} className="group card">
              <summary className="flex cursor-pointer list-none items-center gap-3 font-bold [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">{t(`help.q.${q}.q`)}</span>
                <ChevronDown size={18} aria-hidden className="shrink-0 text-ink/45 transition group-open:rotate-180" />
              </summary>
              <p className="pt-3 text-[15px] leading-relaxed text-ink/70">{t(`help.q.${q}.a`)}</p>
            </details>
          ))}
        </div>

        {options?.support && (
          <section className="card mt-6 space-y-3">
            <h2 className="text-lg font-bold">{t('help.supportTitle')}</h2>
            <p className="text-sm text-ink/65">{t('help.supportText')}</p>
            <a
              href={options.support.url}
              target="_blank"
              rel="noreferrer noopener"
              className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2AABEE] px-5 font-bold text-white shadow-[0_10px_30px_-12px_#2AABEE] transition hover:brightness-110 active:scale-[.98]"
            >
              <Send size={18} aria-hidden /> {t('help.supportButton')}
            </a>
          </section>
        )}

        <Link to={home} className="mt-8 block text-center text-sm font-semibold text-sky hover:underline">
          {t('help.back')}
        </Link>
      </div>
    </div>
  );
}
