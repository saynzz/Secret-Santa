import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/endpoints';
import { ErrorText, GiftBox, Loading, STATUS_DOT } from '../components/ui';
import { Plus } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { formatDate, formatMoney } from '../lib/format';

export function GroupsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const { data, isLoading, error } = useQuery({ queryKey: ['groups'], queryFn: api.groups.list });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t('groups.hello', { name: user?.name ?? '' })}</h1>
        <p className="page-sub">{t('groups.subtitle')}</p>
      </div>

      <div className="flex flex-col gap-3">
        <Link to="/groups/new" className="btn-primary w-full text-base">
          <Plus size={18} aria-hidden /> {t('groups.create')}
        </Link>
        <form
          className="flex gap-2 rounded-xl border border-white/15 bg-white/[.04] p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) nav(`/join/${code.trim().toUpperCase()}`);
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-lg bg-transparent px-3 text-lg font-semibold tracking-[.2em] text-white uppercase outline-none placeholder:font-sans placeholder:tracking-normal placeholder:normal-case placeholder:text-ice/70"
            placeholder={t('groups.codePlaceholder')}
            aria-label={t('groups.joinByCode')}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="rounded-lg border border-candle/60 px-4 py-2.5 text-sm font-semibold text-candle-light transition hover:bg-candle hover:text-ink">{t('groups.joinByCode')}</button>
        </form>
      </div>

      {isLoading && <Loading />}
      <ErrorText error={error} />

      {data?.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="animate-float"><GiftBox size={120} /></div>
          <p className="max-w-[32ch] text-ice">{t('groups.empty')}</p>
        </div>
      )}

      {!!data?.length && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-ice">{t('groups.title')}</h2>
          {data.map((g) => (
            <Link
              key={g.id}
              to={`/groups/${g.id}`}
              className="block rounded-[18px] bg-frost p-5 text-ink shadow-[0_0_0_1px_#d9b26f33,0_18px_40px_-18px_#02061a] transition hover:shadow-[0_0_0_1px_#d9b26f,0_18px_40px_-18px_#02061a]"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-[1.65rem] leading-tight font-semibold">{g.name}</h3>
                <span className="mt-1.5 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink/55">
                  <span aria-hidden className="size-1.5 rounded-full" style={{ background: STATUS_DOT[g.status] }} />
                  {t(`status.${g.status}`)}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-ink/[.07] pt-3 text-sm">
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
          ))}
        </section>
      )}
    </div>
  );
}
