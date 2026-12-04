import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { RecipientInfo } from '../api/types';
import { SendGiftCard } from '../components/Delivery';
import { GiftIdeas } from '../components/GiftIdeas';
import { ThanksView } from '../components/Thanks';
import { WishItem } from './WishlistPage';
import { Avatar, BackLink, ErrorText, GiftBox, Loading, Stamp } from '../components/ui';
import { celebrate, getFx } from '../lib/effects';
import { formatDate } from '../lib/format';
import { MapPin, PenLine } from 'lucide-react';

const openedKey = (groupId: string) => `gift_opened_${groupId}`;

export function RecipientPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, isLoading, error } = useQuery({ queryKey: ['recipient', id], queryFn: () => api.gifts.recipient(id) });
  const { data: group } = useQuery({ queryKey: ['group', id], queryFn: () => api.groups.get(id) });
  const [stage, setStage] = useState<'closed' | 'shaking' | 'opening' | 'open'>(() =>
    localStorage.getItem(openedKey(id)) ? 'open' : 'closed',
  );

  const open = () => {
    if (stage !== 'closed') return;
    localStorage.setItem(openedKey(id), '1');
    if (!getFx()) {
      setStage('open');
      return;
    }
    setStage('shaking');
    setTimeout(() => setStage('opening'), 650);
    setTimeout(() => {
      setStage('open');
      celebrate();
    }, 1250);
  };

  if (isLoading) return <Loading />;
  if (error || !data)
    return (
      <>
        <BackLink to={`/groups/${id}`} />
        <ErrorText error={error} />
      </>
    );

  if (stage !== 'open') {
    return (
      <div className="flex flex-col items-center pt-6 text-center">
        <BackLink to={`/groups/${id}`} />
        <h1 className="page-title mt-2">{t('recipient.surpriseTitle')}</h1>
        <p className="page-sub max-w-[30ch]">{t('recipient.tapToOpen')}</p>
        <button
          onClick={open}
          aria-label={t('recipient.openGift')}
          className="relative mt-10 rounded-3xl p-4"
          style={{ animation: stage === 'shaking' ? 'gift-shake .65s ease-in-out' : undefined }}
        >
          <span aria-hidden className="absolute inset-x-6 bottom-2 h-6 rounded-[50%] bg-black/30 blur-md" />
          {stage === 'opening' && (
            <span
              aria-hidden
              className="absolute inset-0 -z-0 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, #fffaf0 0%, #b4fff0aa 28%, transparent 62%), repeating-conic-gradient(from 0deg, #b4fff044 0deg 3deg, transparent 3deg 15deg)',
                animation: 'burst .7s ease-out forwards',
              }}
            />
          )}
          <div className={stage === 'closed' ? 'animate-float' : ''}>
            <GiftBox
              size={200}
              lidClass={stage === 'opening' ? '[animation:lid-off_.6s_ease-in_forwards]' : ''}
              boxClass={stage === 'opening' ? '[animation:box-sink_.6s_ease-in_.15s_forwards]' : ''}
            />
          </div>
        </button>
        <button onClick={open} className="btn-primary mt-8 px-8 text-base">
          {t('recipient.openGift')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <BackLink to={`/groups/${id}`} />
      {data.mode === 'OFFICE' ? (
        <OfficeCodeTag data={data} groupId={id} exchangeAt={group?.exchangeAt ?? null} />
      ) : (
        <RecipientTag data={data} groupId={id} />
      )}
      {data.thanks && (
        <section className="tag" style={{ animation: 'pop-in .5s ease-out' }}>
          <ThanksView thanks={data.thanks} title={t('thanks.fromRecipient', { name: recipientLabel(data) })} />
        </section>
      )}
      <WishlistCard data={data} budget={group?.budget ?? 0} />
      {data.mode === 'REMOTE' && data.receiver && <SendGiftCard groupId={id} receiverName={data.receiver.name} />}
      <GiftIdeas groupId={id} currency={group?.currency ?? 'KZT'} />
    </div>
  );
}

const recipientLabel = (d: RecipientInfo) => d.receiver?.name ?? d.pickupCode ?? '';

function usePurchased(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: boolean) => api.gifts.setPurchased(groupId, v),
    onSuccess: (r) => {
      if (r.purchased) celebrate('small');
      qc.invalidateQueries({ queryKey: ['recipient', groupId] });
    },
  });
}

function OfficeCodeTag({ data, groupId, exchangeAt }: { data: RecipientInfo; groupId: string; exchangeAt: string | null }) {
  const { t } = useTranslation();
  const purchased = usePurchased(groupId);
  return (
    <section className="tag flex flex-col items-center gap-4 text-center" style={{ animation: 'pop-in .55s ease-out' }}>
      <p className="text-sm font-semibold text-ink/60">{t('office.yourCode')}</p>
      <span className="code-chip" aria-label={t('office.yourCode')}>
        {data.pickupCode}
      </span>
      <p className="max-w-[36ch] text-sm text-ink/70">{t('office.codeExplain')}</p>
      <ol className="w-full space-y-2 text-left text-sm">
        <li className="flex gap-3 rounded-2xl bg-white/[.05] p-3">
          <PenLine size={18} aria-hidden className="mt-0.5 shrink-0 text-candle" />
          <span>{t('office.stepWrite', { code: data.pickupCode })}</span>
        </li>
        <li className="flex gap-3 rounded-2xl bg-white/[.05] p-3">
          <MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-candle" />
          <span>
            {data.place ? t('office.stepBringPlace', { place: data.place }) : t('office.stepBring')}
            {exchangeAt && <span className="text-ink/55"> {t('office.until', { date: formatDate(exchangeAt) })}</span>}
          </span>
        </li>
      </ol>
      <div className="mt-1 flex w-full flex-col gap-2 sm:flex-row">
        <button
          className={`${data.purchased ? 'btn-secondary' : 'btn-primary'} flex-1`}
          onClick={() => purchased.mutate(!data.purchased)}
          aria-pressed={data.purchased}
        >
          {data.purchased ? t('recipient.purchased') : t('recipient.markPurchased')}
        </button>
        <Link to={`/groups/${groupId}/chat/recipient`} className="btn-secondary flex-1">
          {t('group.chatRecipient')}
        </Link>
      </div>
    </section>
  );
}

function RecipientTag({ data, groupId }: { data: RecipientInfo; groupId: string }) {
  const { t } = useTranslation();
  const purchased = usePurchased(groupId);
  if (!data.receiver) return null;

  return (
    <section className="tag flex flex-col items-center gap-3 text-center" style={{ animation: 'pop-in .55s ease-out' }}>
      <svg aria-hidden width="60" height="40" viewBox="0 0 60 40" className="absolute -top-9 left-1/2 -translate-x-1/2">
        <path d="M30 40 C30 20 10 18 6 2 M30 40 C30 22 48 18 54 4" stroke="#5ccfff" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
      <p className="text-sm font-semibold text-ink/55">{t('recipient.title')}</p>
      <div className="rounded-full p-1 ring-1 ring-candle">
        <Avatar user={data.receiver} size={96} />
      </div>
      <h1 className="font-display text-[2.6rem] leading-[1.05] font-semibold">{data.receiver.name}</h1>
      <div className="mt-1 flex w-full flex-col gap-2 sm:flex-row">
        <button
          className={`${data.purchased ? 'btn-secondary' : 'btn-primary'} flex-1`}
          onClick={() => purchased.mutate(!data.purchased)}
          aria-pressed={data.purchased}
        >
          {data.purchased ? t('recipient.purchased') : t('recipient.markPurchased')}
        </button>
        <Link to={`/groups/${groupId}/chat/recipient`} className="btn-secondary flex-1">
          {t('group.chatRecipient')}
        </Link>
      </div>
    </section>
  );
}

function WishlistCard({ data, budget }: { data: RecipientInfo; budget: number }) {
  const { t } = useTranslation();
  const w = data.wishlist;
  return (
    <section className="letter space-y-3">
      <Stamp className="absolute top-4 right-4" />
      <h2 className="letter-greeting pr-20">{t('wishlist.greeting')}</h2>
      <p className="pr-20 text-sm text-ink/55">{t('recipient.letterFrom', { name: recipientLabel(data) })}</p>
      {w.items.length === 0 && <p className="text-ink/55">{t('recipient.wishlistEmpty')}</p>}
      <ul className="space-y-2">
        {w.items.map((i) => (
          <WishItem key={i.id} item={i} budget={budget} />
        ))}
      </ul>
      {(w.dontGift || w.sizes || w.interests) && (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {w.interests && (
            <div className="rounded-2xl bg-sky/[.08] p-3 sm:col-span-2">
              <dt className="font-bold text-sky">{t('recipient.interests')}</dt>
              <dd className="break-words text-ink/75">{w.interests}</dd>
            </div>
          )}
          {w.dontGift && (
            <div className="rounded-2xl bg-lantern/[.08] p-3">
              <dt className="font-bold text-lantern-dark">{t('recipient.dontGift')}</dt>
              <dd className="text-ink/75">{w.dontGift}</dd>
            </div>
          )}
          {w.sizes && (
            <div className="rounded-2xl bg-spruce/[.08] p-3">
              <dt className="font-bold text-spruce">{t('recipient.sizes')}</dt>
              <dd className="text-ink/75">{w.sizes}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
