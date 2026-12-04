import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, KeyRound, LogOut, MapPin, Phone, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import type { CourierShipment, DeliveryAddress, ShipmentStatus } from '../api/types';
import { ErrorText, Loading, NorthStar } from '../components/ui';
import { formatDate } from '../lib/format';

const KEY = 'santa_courier_token';
const NEXT: Partial<Record<ShipmentStatus, Exclude<ShipmentStatus, 'REQUESTED'>>> = {
  REQUESTED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED',
};

export function CourierPage() {
  const { t } = useTranslation();
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) ?? '');
  const [input, setInput] = useState('');
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['courier', token],
    queryFn: () => api.courier.list(token),
    enabled: Boolean(token),
    refetchInterval: 10_000,
  });
  const move = useMutation({
    mutationFn: ({ code, status }: { code: string; status: Exclude<ShipmentStatus, 'REQUESTED'> }) => api.courier.setStatus(token, code, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['courier', token] }),
  });

  const login = (e: FormEvent) => {
    e.preventDefault();
    sessionStorage.setItem(KEY, input);
    setToken(input);
  };

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-5 py-10">
      <header className="mb-6 flex items-center gap-3">
        <NorthStar size={28} />
        <div className="mr-auto">
          <h1 className="font-display text-[2rem] leading-none font-semibold text-white">{t('courier.title')}</h1>
          <p className="mt-1 text-sm text-ice">{t('courier.sub')}</p>
        </div>
        {token && (
          <button
            className="btn-ghost min-h-10 px-3"
            aria-label={t('nav.logout')}
            onClick={() => {
              sessionStorage.removeItem(KEY);
              setToken('');
            }}
          >
            <LogOut size={16} />
          </button>
        )}
      </header>

      {!token ? (
        <form onSubmit={login} className="tag max-w-sm space-y-3">
          <label className="label" htmlFor="ctoken">{t('courier.token')}</label>
          <input id="ctoken" className="input" type="password" required value={input} onChange={(e) => setInput(e.target.value)} />
          <button className="btn-primary w-full">
            <KeyRound size={16} /> {t('courier.login')}
          </button>
        </form>
      ) : isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorText error={error} />
      ) : (
        <div className="space-y-3">
          {data?.length === 0 && <p className="text-ice">{t('courier.empty')}</p>}
          {data?.map((s) => (
            <CourierRow key={s.trackingCode} s={s} onMove={(status) => move.mutate({ code: s.trackingCode, status })} busy={move.isPending} />
          ))}
          <ErrorText error={move.error} />
        </div>
      )}
    </div>
  );
}

function CourierRow({ s, onMove, busy }: { s: CourierShipment; onMove: (st: Exclude<ShipmentStatus, 'REQUESTED'>) => void; busy: boolean }) {
  const { t } = useTranslation();
  const next = NEXT[s.status];
  return (
    <article className="card space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <code className="font-bold tracking-wider">{s.trackingCode}</code>
        <span className="rounded-full bg-ink/[.06] px-2.5 py-0.5 text-xs font-semibold">{t(`delivery.status.${s.status}`)}</span>
        <span className="text-xs text-ink/50">
          {t(`delivery.parcel${s.parcel}`)} · {formatDate(s.updatedAt)}
        </span>
      </div>
      {s.from && s.to ? (
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <AddressBlock title={t('courier.from')} a={s.from} />
          <ArrowRight className="hidden self-center text-candle sm:block" size={20} aria-hidden />
          <AddressBlock title={t('courier.to')} a={s.to} />
        </div>
      ) : (
        <p className="text-sm text-ink/50">{t('courier.wiped')}</p>
      )}
      {next && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy} onClick={() => onMove(next)}>
            {t(`courier.to_${next}`)}
          </button>
          <button className="btn-secondary" disabled={busy} onClick={() => onMove('CANCELLED')}>
            {t('courier.cancel')}
          </button>
        </div>
      )}
    </article>
  );
}

function AddressBlock({ title, a }: { title: string; a: DeliveryAddress }) {
  return (
    <div className="space-y-1 rounded-xl bg-white p-3 text-sm ring-1 ring-ink/[.06]">
      <div className="text-xs font-semibold text-[#a8823f]">{title}</div>
      <div className="flex items-center gap-1.5 font-semibold">
        <User size={14} aria-hidden /> {a.fullName}
      </div>
      <div className="flex items-center gap-1.5">
        <Phone size={14} aria-hidden /> {a.phone}
      </div>
      <div className="flex items-start gap-1.5">
        <MapPin size={14} className="mt-0.5" aria-hidden /> {a.city}, {a.address}
      </div>
      {a.comment && <div className="text-ink/55">{a.comment}</div>}
    </div>
  );
}
