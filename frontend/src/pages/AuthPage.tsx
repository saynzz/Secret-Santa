import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { Locale } from '../api/types';
import { Garland } from '../components/festive/Garland';
import { SantaSleigh } from '../components/festive/SantaSleigh';
import { Moon, Mountains } from '../components/festive/Sky';
import { Snowfall } from '../components/festive/Snowfall';
import { LogoStar } from '../components/Layout';
import { ErrorText } from '../components/ui';
import { useAuth } from '../lib/auth';

const LANGS: { code: Locale; label: string }[] = [
  { code: 'ru', label: 'Рус' },
  { code: 'kk', label: 'Қаз' },
  { code: 'en', label: 'Eng' },
];

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { t, i18n } = useTranslation();
  const { user, setSession } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  const [form, setForm] = useState({ email: '', password: '', name: '' });

  const m = useMutation({
    mutationFn: () =>
      mode === 'login'
        ? api.auth.login({ email: form.email, password: form.password })
        : api.auth.register({ ...form, locale: i18n.language as Locale }),
    onSuccess: (r) => {
      setSession(r);
      nav(next, { replace: true });
    },
  });

  if (user) return <Navigate to={next} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  const other = mode === 'login' ? '/register' : '/login';

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <Snowfall />
      <Garland className="absolute inset-x-0 top-0 z-[6]" />
      <Moon size={150} className="absolute top-16 right-[-24px]" />
      <SantaSleigh top={108} scale={0.62} firstDelay={900} every={30000} />

      <div className="absolute top-14 left-4 z-10 flex gap-1 rounded-full border border-white/15 bg-night/60 p-1 backdrop-blur">
        {LANGS.map((l) => (
          <button
            key={l.code}
            onClick={() => i18n.changeLanguage(l.code)}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              i18n.language === l.code ? 'bg-candle text-ink' : 'text-white/75 hover:text-white'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <div className="relative z-10 mx-auto w-full max-w-sm px-5 pt-52">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <LogoStar size={44} />
          </div>
          <h1 className="font-display text-[3.4rem] leading-none font-semibold text-white [text-shadow:0_0_40px_#f0d9a840]">
            {t('app.title')}
          </h1>
          <p className="mx-auto mt-3 max-w-[30ch] text-ice">{t('auth.tagline')}</p>
        </div>

        <form onSubmit={submit} className="tag space-y-4">
          <h2 className="text-center font-display text-[1.7rem] font-semibold">{t(`auth.${mode}`)}</h2>
          {mode === 'register' && (
            <div>
              <label className="label" htmlFor="name">{t('auth.name')}</label>
              <input id="name" className="input" required autoComplete="given-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">{t('auth.email')}</label>
            <input id="email" className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="password">{t('auth.password')}</label>
            <input id="password" className="input" type="password" required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <ErrorText error={m.error} />
          <button className="btn-primary w-full" disabled={m.isPending}>
            {t(mode === 'login' ? 'auth.submitLogin' : 'auth.submitRegister')}
          </button>
          <Link to={`${other}?next=${encodeURIComponent(next)}`} className="block text-center text-sm font-medium text-ink/60 underline-offset-4 hover:text-ink hover:underline">
            {t(mode === 'login' ? 'auth.noAccount' : 'auth.haveAccount')}
          </Link>
        </form>
      </div>

      <Mountains className="relative z-[1] mt-auto h-24 pt-10" />
      <div className="h-6 bg-[#16244e]" />
    </div>
  );
}
