import { useQuery } from '@tanstack/react-query';
import { Loader2, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import type { AuthResponse } from '../api/types';

export function useAuthOptions() {
  return useQuery({ queryKey: ['auth-options'], queryFn: api.auth.options, staleTime: 5 * 60_000, retry: false });
}

export function TelegramLogin({ onSession }: { onSession: (r: AuthResponse) => void }) {
  const { t } = useTranslation();
  const { data: options } = useAuthOptions();
  const enabled = Boolean(options?.telegram);
  const [waiting, setWaiting] = useState(false);
  const [expired, setExpired] = useState(false);

  const start = useQuery({
    queryKey: ['tg-login-start'],
    queryFn: api.auth.telegramStart,
    enabled,
    staleTime: 8 * 60_000,
    gcTime: 0,
    retry: false,
  });

  const refetchRef = useRef(start.refetch);
  refetchRef.current = start.refetch;
  const sessionRef = useRef(onSession);
  sessionRef.current = onSession;
  const code = start.data?.code;

  useEffect(() => {
    if (!waiting || !code) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await api.auth.telegramCheck(code);
        if (!alive) return;
        if (r.status === 'confirmed') {
          alive = false;
          sessionRef.current({ token: r.token, user: r.user });
        } else if (r.status === 'expired') {
          alive = false;
          setWaiting(false);
          setExpired(true);
          void refetchRef.current();
        }
      } catch {
        return;
      }
    };
    const timer = setInterval(tick, 2000);
    const onFocus = () => void tick();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [waiting, code]);

  if (!enabled) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-ink/45" aria-hidden>
        <span className="h-px flex-1 bg-white/10" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-white/10" />
      </div>
      <a
        href={start.data?.url ?? '#'}
        target="_blank"
        rel="noreferrer noopener"
        aria-disabled={!start.data}
        onClick={(e) => {
          if (!start.data) {
            e.preventDefault();
            return;
          }
          setExpired(false);
          setWaiting(true);
        }}
        className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2AABEE] px-5 font-bold text-white shadow-[0_10px_30px_-12px_#2AABEE] transition hover:brightness-110 active:scale-[.98] aria-disabled:opacity-60"
      >
        {start.isFetching && !start.data ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} aria-hidden />}
        {t('auth.telegram')}
      </a>
      {waiting && (
        <p className="flex items-start gap-2 text-sm text-ink/65" role="status">
          <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-sky" aria-hidden />
          {t('auth.telegramWaiting', { bot: options?.telegram?.bot })}
        </p>
      )}
      {expired && <p className="text-sm text-lantern">{t('auth.telegramExpired')}</p>}
      {start.isError && <p className="text-sm text-lantern">{t('auth.telegramUnavailable')}</p>}
    </div>
  );
}
