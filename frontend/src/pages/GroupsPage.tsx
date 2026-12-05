import { useQuery } from '@tanstack/react-query';
import { Building2, Plane, Plus, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { GroupSummary } from '../api/types';
import { StageDots } from '../components/StageGarland';
import { useAuthOptions } from '../components/TelegramLogin';
import { ErrorText, GiftBox, Loading } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatDate, formatMoney } from '../lib/format';

export function GroupsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState('');
  const joinRef = useRef<HTMLInputElement>(null);
  const { data, isLoading, error } = useQuery({ queryKey: ['groups'], queryFn: api.groups.list });

  useEffect(() => {
    if (params.get('join') !== '1') return;
    joinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    joinRef.current?.focus();
    setParams({}, { replace: true });
  }, [params, setParams]);

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="page-title text-[2.2rem] sm:text-[2.6rem]">{t('groups.hello', { name: user?.name ?? '' })}</h1>
          <p className="page-sub">{t('groups.subtitle')}</p>
        </div>
        <form
          className="glass flex w-full gap-2 rounded-2xl p-1.5 md:w-[360px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) nav(`/join/${code.trim().toUpperCase()}`);
          }}
        >
          <input
            ref={joinRef}
            className="min-w-0 flex-1 rounded-xl bg-transparent px-3 text-lg font-semibold tracking-[.2em] text-white uppercase outline-none placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:normal-case placeholder:text-ice/70"
            placeholder={t('groups.codePlaceholder')}
            aria-label={t('groups.joinByCode')}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20">{t('groups.joinByCode')}</button>
        </form>
      </section>

      <TelegramNudge />

      {isLoading && <Loading />}
      <ErrorText error={error} />

      {data?.length === 0 && (
        <div className="glass flex flex-col items-center gap-4 rounded-[28px] px-6 py-10 text-center">
          <div className="animate-float">
            <GiftBox size={120} />
          </div>
          <p className="max-w-[34ch] text-ice">{t('groups.empty')}</p>
          <Link to="/groups/new" className="btn-primary">
            <Plus size={18} aria-hidden /> {t('groups.create')}
          </Link>
        </div>
      )}

      {!!data?.length && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-white">{t('groups.title')}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {data.map((g) => (
              <GroupCard key={g.id} g={g} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function GroupCard({ g }: { g: GroupSummary }) {
  const { t } = useTranslation();
  const office = g.mode === 'OFFICE';
  return (
    <Link to={`/groups/${g.id}`} className="gift-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-[1.45rem] leading-tight font-bold">{g.name}</h3>
        <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/[.07] px-2.5 py-1 text-xs font-semibold text-ice">
          {office ? <Building2 size={13} aria-hidden /> : <Plane size={13} aria-hidden />}
          {t(office ? 'mode.office' : 'mode.remote')}
        </span>
      </div>
      <div className="mt-2.5">
        <StageDots g={g} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-sm">
        <div>
          <dt className="text-ink/50">{t('groups.budget')}</dt>
          <dd className="font-semibold">{formatMoney(g.budget, g.currency)}</dd>
        </div>
        <div>
          <dt className="text-ink/50">{t('group.members')}</dt>
          <dd className="font-semibold">{g.membersCount}</dd>
        </div>
        <div>
          <dt className="text-ink/50">{t('groups.exchangeAt')}</dt>
          <dd className="font-semibold">{formatDate(g.exchangeAt, false)}</dd>
        </div>
      </dl>
      {g.myRole === 'ORGANIZER' && <p className="mt-2 text-xs font-semibold text-ink/45">{t('groups.youOrganize')}</p>}
    </Link>
  );
}

const NUDGE_KEY = 'tg_nudge_hidden';

function TelegramNudge() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: options } = useAuthOptions();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (hidden || !user || user.telegramLinked || !options?.telegram) return null;
  return (
    <section className="glass relative flex items-center gap-4 rounded-2xl p-4 pr-12">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#2AABEE] text-white" aria-hidden>
        <Send size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t('groups.tgNudgeTitle')}</p>
        <p className="text-sm text-ink/60">{t('groups.tgNudgeText')}</p>
        <Link to="/profile" className="mt-1.5 inline-block text-sm font-bold text-sky hover:underline">
          {t('groups.tgNudgeAction')}
        </Link>
      </div>
      <button
        aria-label={t('common.close')}
        className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-ink/40 hover:bg-white/10 hover:text-ink"
        onClick={() => {
          try {
            localStorage.setItem(NUDGE_KEY, '1');
          } catch {
            return setHidden(true);
          }
          setHidden(true);
        }}
      >
        <X size={16} />
      </button>
    </section>
  );
}
