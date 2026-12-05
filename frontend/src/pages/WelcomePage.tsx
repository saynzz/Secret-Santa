import { EyeOff, Gift, MessageCircle, Shuffle, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { pickLanguage } from '../i18n';
import { Link, Navigate } from 'react-router-dom';
import type { Locale } from '../api/types';
import { Aurora } from '../components/festive/Aurora';
import { Snowfall } from '../components/festive/Snowfall';
import { WinterScene } from '../components/festive/WinterScene';
import { LogoStar } from '../components/Layout';
import { GiftBox } from '../components/ui';
import { useAuth } from '../lib/auth';

const LANGS: { code: Locale; label: string }[] = [
  { code: 'ru', label: 'Рус' },
  { code: 'kk', label: 'Қаз' },
  { code: 'en', label: 'Eng' },
];

export function WelcomePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  if (user) return <Navigate to="/" replace />;

  const steps: { icon: ReactNode; key: string }[] = [
    { icon: <Users size={22} />, key: 'gather' },
    { icon: <Shuffle size={22} />, key: 'draw' },
    { icon: <MessageCircle size={22} />, key: 'chat' },
    { icon: <Gift size={22} />, key: 'reveal' },
  ];

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <Snowfall />
      <Aurora />

      <nav className="relative z-10 mx-auto flex w-full max-w-5xl items-center gap-3 px-5 pt-14">
        <span className="mr-auto flex items-center gap-2.5 text-white">
          <LogoStar />
          <span className="font-display text-[1.25rem] leading-none font-semibold whitespace-nowrap sm:text-[1.45rem]">{t('app.title')}</span>
        </span>
        <div className="hidden gap-1 rounded-full border border-white/15 bg-night/60 p-1 backdrop-blur sm:flex">
          {LANGS.map((l) => (
            <button
              key={l.code}
              onClick={() => pickLanguage(l.code)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${i18n.language === l.code ? 'bg-candle text-night' : 'text-white/75 hover:text-white'}`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <Link to="/login" className="btn-ghost min-h-10 px-4 text-sm">
          {t('auth.submitLogin')}
        </Link>
      </nav>

      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 pt-14 pb-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
        <div className="text-center lg:text-left">
          <h1 className="font-display text-[3.6rem] leading-[.95] font-semibold text-white [text-shadow:0_0_50px_#b4fff040] sm:text-[5rem]">
            {t('landing.title')}
          </h1>
          <p className="mx-auto mt-5 max-w-[34ch] text-lg text-ice lg:mx-0">{t('landing.lead')}</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <Link to="/register" className="btn-primary px-8 text-base whitespace-nowrap">
              {t('landing.start')}
            </Link>
            <Link to="/login" className="btn-ghost px-8 text-base whitespace-nowrap">
              {t('landing.haveAccount')}
            </Link>
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-sm text-ice/80 lg:justify-start">
            <EyeOff size={16} aria-hidden className="shrink-0 text-candle" />
            {t('landing.anonymity')}
          </p>
        </div>

        <div className="relative mx-auto grid place-items-center">
          <div className="relative mt-16 hidden animate-float lg:mt-24 lg:block">
            <GiftBox size={220} />
          </div>
          <div className="relative mt-16 animate-float lg:hidden">
            <GiftBox size={140} />
          </div>
        </div>
      </main>

      <section className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-4">
        <h2 className="mb-4 text-center font-display text-3xl font-semibold text-white lg:text-left">{t('landing.howTitle')}</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.key} className="tag flex flex-col gap-3 !p-5 !pt-6">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-full border border-candle/50 text-[#5ccfff]" aria-hidden>
                  {s.icon}
                </span>
                <span className="font-display text-3xl font-semibold text-ink/20" aria-hidden>
                  {i + 1}
                </span>
              </div>
              <h3 className="font-bold">{t(`landing.steps.${s.key}.title`)}</h3>
              <p className="text-sm text-ink/60">{t(`landing.steps.${s.key}.text`)}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center">
          <Link to="/help" className="text-sm font-semibold text-ice underline-offset-4 hover:text-white hover:underline">
            {t('help.link')}
          </Link>
        </p>
      </section>

      <WinterScene />
    </div>
  );
}
