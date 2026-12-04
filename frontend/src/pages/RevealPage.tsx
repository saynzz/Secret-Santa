import { Hourglass, PackageCheck, PartyPopper } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { RevealPair } from '../api/types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { Avatar, BackLink, ErrorText, Loading, NorthStar } from '../components/ui';
import { celebrate, getFx } from '../lib/effects';

const STEP_MS = 650;

export function RevealPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, isLoading, error } = useQuery({ queryKey: ['reveal', id], queryFn: () => api.reveal.pairs(id) });
  const [shown, setShown] = useState(0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!data?.length) return;
    if (!getFx()) {
      setShown(data.length);
      return;
    }
    setShown(0);
    const timers = data.map((_, i) => window.setTimeout(() => setShown(i + 1), 600 + i * STEP_MS));
    timers.push(window.setTimeout(() => celebrate(), 600 + data.length * STEP_MS));
    return () => timers.forEach(clearTimeout);
  }, [data, run]);

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-5">
      <BackLink to={`/groups/${id}`} />
      <div>
        <h1 className="page-title">{t('reveal.title')}</h1>
        <p className="page-sub">{t('reveal.subtitle')}</p>
      </div>
      <ErrorText error={error} />

      <ul className="space-y-3">
        {data?.map((p, i) => (
          <li key={p.giver.id} className={`flip ${i < shown ? 'is-flipped' : ''}`}>
            <div className="flip-inner">
              <div className="relative flex h-[88px] items-center justify-center rounded-[18px] border border-candle/50 bg-[repeating-linear-gradient(45deg,#16244e_0_10px,#1a2a5a_10px_11px),repeating-linear-gradient(-45deg,transparent_0_10px,#5ccfff1f_10px_11px)]">
                <span aria-hidden className="absolute inset-1.5 rounded-[13px] border border-candle/25" />
                <NorthStar size={30} />
              </div>
              <div className="flip-back flex min-h-[88px] items-center gap-3 rounded-[18px] bg-frost px-4 py-3 shadow-[0_0_0_1px_#5ccfff55,0_18px_40px_-18px_#02061a]">
                <Person user={p.giver} />
                <svg aria-hidden width="36" height="16" viewBox="0 0 36 16" className="shrink-0">
                  <path d="M2 8 H30 M24 2 L32 8 L24 14" stroke="#3aa8d8" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <Person user={p.receiver} />
                <span className="ml-auto text-[#5ccfff]" title={p.received ? t('recipient.received') : p.purchased ? t('recipient.purchased') : ''}>
                  {p.received ? <PartyPopper size={20} /> : p.purchased ? <PackageCheck size={20} /> : <Hourglass size={20} />}
                </span>
              </div>
            </div>
            {p.thanks && i < shown && <RevealThanks groupId={id} pair={p} />}
          </li>
        ))}
      </ul>

      {!!data?.length && shown >= data.length && (
        <button className="btn-ghost w-full" onClick={() => setRun((n) => n + 1)}>
          {t('reveal.again')}
        </button>
      )}
    </div>
  );
}

function Person({ user }: { user: { id: string; name: string; avatarUrl: string | null } }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      <Avatar user={user} size={40} />
      <span className="max-w-[9ch] truncate text-sm font-bold">{user.name}</span>
    </div>
  );
}

function RevealThanks({ groupId, pair }: { groupId: string; pair: RevealPair }) {
  const { t } = useTranslation();
  const [full, setFull] = useState<string | null>(null);
  const th = pair.thanks!;
  const open = async () => {
    if (!th.hasPhoto) return;
    setFull((await api.reveal.photo(groupId, pair.giver.id)).photo);
  };
  return (
    <>
      <div className="mx-3 -mt-2 flex items-start gap-3 rounded-b-[16px] border border-t-0 border-candle/30 bg-white/[.06] px-4 pt-4 pb-3 text-white" style={{ animation: 'pop-in .4s ease-out' }}>
        {th.thumb && (
          <button onClick={open} aria-label={t('thanks.openPhoto')} className="shrink-0">
            <img src={th.thumb} alt="" className="size-14 rounded-lg object-cover ring-1 ring-candle/40" />
          </button>
        )}
        <p className="font-display text-lg leading-snug text-white/90">«{th.text}»</p>
      </div>
      {full && (
        <button className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setFull(null)} aria-label={t('common.close')}>
          <img src={full} alt="" className="max-h-full max-w-full rounded-xl" />
        </button>
      )}
    </>
  );
}
