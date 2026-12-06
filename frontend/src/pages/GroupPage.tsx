import { ArrowLeftRight, Building2, Check, ChevronRight, Gift, Hourglass, ListChecks, LockKeyhole, MapPin, MessageCircle, PackageCheck, PartyPopper, Plane, Share2, ShieldAlert, Shuffle, Truck, VenetianMask, Wallet, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { GroupDetail } from '../api/types';
import { StageGarland } from '../components/StageGarland';
import { InviteQrButton } from '../components/InviteQr';
import { ThanksForm } from '../components/Thanks';
import { Avatar, BackLink, Chip, ErrorText, GiftBox, Loading, StatusPill } from '../components/ui';
import { useAuth } from '../lib/auth';
import { celebrate, flySanta } from '../lib/effects';
import { formatDate, formatMoney, inviteLink } from '../lib/format';

export function GroupPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: g, isLoading, error } = useQuery({ queryKey: ['group', id], queryFn: () => api.groups.get(id) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['group', id] });

  const remove = useMutation({
    mutationFn: () => (g?.myRole === 'ORGANIZER' ? api.groups.delete(id) : api.groups.leave(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['groups'] });
      nav('/');
    },
  });

  if (isLoading) return <Loading />;
  if (error || !g) return <ErrorText error={error} />;
  const isOrg = g.myRole === 'ORGANIZER';

  return (
    <div className="space-y-5">
      <BackLink to="/" />

      <header className="space-y-3">
        <StatusPill status={g.status} />
        <h1 className="font-display text-[2.4rem] leading-[1.05] font-semibold text-white">{g.name}</h1>
        <div className="flex flex-wrap gap-2">
          <Chip dark icon={<Wallet size={15} />}>{formatMoney(g.budget, g.currency)}</Chip>
          <Chip dark icon={<Shuffle size={15} />}>{formatDate(g.drawAt)}</Chip>
          <Chip dark icon={<Gift size={15} />}>{formatDate(g.exchangeAt)}</Chip>
          <Chip dark icon={g.mode === 'OFFICE' ? <Building2 size={15} /> : <Plane size={15} />}>
            {t(g.mode === 'OFFICE' ? 'mode.office' : 'mode.remote')}
          </Chip>
          {g.mode === 'OFFICE' && g.place && <Chip dark icon={<MapPin size={15} />}>{g.place}</Chip>}
        </div>
      </header>

      <StageGarland g={g} />

      {isOrg && g.lastDrawError && (
        <p className="rounded-xl border border-[#ff6fae]/50 bg-[#ff6fae]/10 px-4 py-3 text-sm text-white">
          <b>{t('group.drawError')}.</b> {g.lastDrawError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-5">
          {g.status === 'OPEN' ? <OpenStage g={g} onChange={refresh} /> : <DrawnStage g={g} />}
        </div>

        <aside className="space-y-3 lg:sticky lg:top-6">
          <section className="card">
            <h2 className="mb-4 text-base font-bold">
              {t('group.members')} <span className="text-ink/40">{g.members.length}</span>
            </h2>
            <ul className="divide-y divide-ink/[.07]">
              {g.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2.5">
                  <Avatar user={m} size={40} />
                  <div className="mr-auto min-w-0">
                    <div className="truncate font-bold">
                      {m.name}
                      {m.id === user?.id && <span className="font-semibold text-ink/40">, {t('group.you')}</span>}
                    </div>
                    <div className="text-sm text-ink/50">
                      {m.hasWishlist === null
                        ? m.role === 'ORGANIZER'
                          ? t('groups.organizer')
                          : t('group.member')
                        : `${m.role === 'ORGANIZER' ? `${t('groups.organizer')}, ` : ''}${m.hasWishlist ? t('group.wishlistFilled') : t('group.wishlistEmpty')}`}
                    </div>
                  </div>
                  {m.hasWishlist && <ListChecks aria-hidden size={18} className="text-candle" />}
                  {isOrg && g.status === 'OPEN' && m.id !== user?.id && (
                    <button
                      aria-label={t('group.removeMember', { name: m.name })}
                      className="grid size-9 place-items-center rounded-full text-ink/30 transition hover:bg-lantern/10 hover:text-lantern"
                      onClick={() => api.groups.removeMember(id, m.id).then(refresh)}
                    >
                      <X size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {(isOrg || g.status === 'OPEN') && (
            <button
              className="w-full py-2 text-sm font-medium text-ice/60 transition hover:text-[#ff9cc8]"
              onClick={() => confirm(isOrg ? t('group.deleteConfirm') : `${t('group.leave')}?`) && remove.mutate()}
            >
              {isOrg ? t('group.delete') : t('group.leave')}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}

function OpenStage({ g, onChange }: { g: GroupDetail; onChange: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const isOrg = g.myRole === 'ORGANIZER';
  const link = inviteLink(g.inviteCode);

  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: g.name, text: t('group.shareText', { name: g.name }), url: link }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <section className="relative overflow-hidden rounded-[22px] bg-frost text-ink shadow-[0_18px_40px_-18px_#02061a]">
        <div className="p-5 pb-4">
          <h2 className="font-bold">{t('group.invite')}</h2>
          <p className="mt-1 text-sm text-ink/55">{t('group.inviteHint')}</p>
        </div>
        <div className="relative border-t-2 border-dashed border-ink/15 px-5 py-4">
          <span aria-hidden className="absolute -top-3 -left-3 size-6 rounded-full bg-night" />
          <span aria-hidden className="absolute -top-3 -right-3 size-6 rounded-full bg-night" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <code className="text-[1.6rem] font-bold tracking-[.22em] text-white tabular-nums">{g.inviteCode}</code>
            <div className="flex flex-wrap gap-2">
              <InviteQrButton link={link} code={g.inviteCode} groupName={g.name} />
              <button className="btn-secondary" onClick={share}>
                {copied ? <Check size={16} /> : <Share2 size={16} />}
                {copied ? t('group.copied') : t('group.share')}
              </button>
            </div>
          </div>
        </div>
      </section>

      <Link to={`/groups/${g.id}/wishlist`} className="flex items-center gap-4 rounded-[18px] border border-white/12 bg-white/[.05] p-4 text-white transition hover:border-candle/50">
        <span className="grid size-12 place-items-center rounded-full border border-candle/40 text-candle">
          <ListChecks size={22} />
        </span>
        <div className="mr-auto">
          <div className="font-bold">{t('group.myWishlist')}</div>
          <div className="text-sm text-ice">{t('group.wishlistHint')}</div>
        </div>
        <ChevronRight aria-hidden size={20} className="text-ice" />
      </Link>
      {g.mode === 'REMOTE' && <DeliveryTile groupId={g.id} />}

      {g.members.length === 3 && (
        <p className="flex gap-3 rounded-xl border border-candle/40 bg-candle/[.08] px-4 py-3 text-sm text-candle-light">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
          {t('group.threeWarning')}
        </p>
      )}

      {isOrg && <OrganizerDraw g={g} onChange={onChange} />}
    </>
  );
}

function OrganizerDraw({ g, onChange }: { g: GroupDetail; onChange: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [checkMsg, setCheckMsg] = useState('');
  const { data: exclusions } = useQuery({ queryKey: ['exclusions', g.id], queryFn: () => api.exclusions.list(g.id) });
  const refreshEx = () => qc.invalidateQueries({ queryKey: ['exclusions', g.id] });

  const add = useMutation({
    mutationFn: () => api.exclusions.add(g.id, a, b),
    onSuccess: () => {
      setA('');
      setB('');
      setCheckMsg('');
      refreshEx();
    },
  });
  const check = useMutation({
    mutationFn: () => api.draw.check(g.id),
    onSuccess: () => setCheckMsg(t('group.checkOk')),
    onError: () => setCheckMsg(''),
  });
  const run = useMutation({
    mutationFn: () => api.draw.run(g.id),
    onSuccess: () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      celebrate();
      setTimeout(flySanta, 400);
      onChange();
    },
  });

  return (
    <>
      <section className="card space-y-4">
        <div>
          <h2 className="font-bold">{t('group.exclusions')}</h2>
          <p className="mt-1 text-sm text-ink/55">{t('group.exclusionsHint')}</p>
        </div>
        {!!exclusions?.length && (
          <ul className="flex flex-wrap gap-2">
            {exclusions.map((e) => (
              <li key={e.id} className="inline-flex items-center gap-2 rounded-full bg-ink/[.06] py-1.5 pr-1.5 pl-3.5 text-sm font-semibold">
                {e.userA.name} <ArrowLeftRight aria-hidden size={14} className="text-candle" /> {e.userB.name}
                <button
                  aria-label={t('wishlist.remove')}
                  className="grid size-6 place-items-center rounded-full text-ink/40 transition hover:bg-lantern hover:text-white"
                  onClick={() => api.exclusions.remove(g.id, e.id).then(refreshEx)}
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          {[
            { v: a, s: setA },
            { v: b, s: setB },
          ].map((x, i) => (
            <select key={i} className="input" value={x.v} onChange={(e) => x.s(e.target.value)} aria-label={t('group.pickMember')}>
              <option value="">{t('group.pickMember')}</option>
              {g.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ))}
          <button className="btn-secondary" disabled={!a || !b || add.isPending} onClick={() => add.mutate()}>
            {t('group.addExclusion')}
          </button>
        </div>
        <ErrorText error={add.error} />
      </section>

      <section className="tag space-y-4 text-center">
        <div className="flex justify-center">
          <span className="grid size-14 place-items-center rounded-full border border-candle/50 text-candle">
            <Shuffle size={24} />
          </span>
        </div>
        <h2 className="font-display text-[1.7rem] font-semibold">{t('group.drawTitle')}</h2>
        <p className="text-sm text-ink/60">{t('group.autoDrawHint', { date: formatDate(g.drawAt) })}</p>
        <ErrorText error={check.error || run.error} />
        {checkMsg && (
          <p className="flex items-center justify-center gap-2 rounded-xl bg-spruce/10 px-4 py-2.5 text-sm font-semibold text-spruce">
            <Check size={16} /> {checkMsg}
          </p>
        )}
        <button className="btn-primary w-full text-base" disabled={run.isPending} onClick={() => confirm(t('group.drawConfirm')) && run.mutate()}>
          {t('group.drawNow')}
        </button>
        <button className="w-full text-sm font-bold text-ink/55 hover:text-ink" onClick={() => check.mutate()} disabled={check.isPending}>
          {t('group.checkDraw')}
        </button>
      </section>
    </>
  );
}

function DrawnStage({ g }: { g: GroupDetail }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: myGift } = useQuery({ queryKey: ['myGift', g.id], queryFn: () => api.gifts.myGift(g.id) });
  const received = useMutation({
    mutationFn: (v: boolean) => api.gifts.setReceived(g.id, v),
    onSuccess: (r) => {
      if (r.received) celebrate('small');
      qc.invalidateQueries({ queryKey: ['myGift', g.id] });
    },
  });
  const reveal = useMutation({
    mutationFn: () => api.reveal.run(g.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['group', g.id] }),
  });
  const exchange = useMutation({
    mutationFn: () => api.reveal.exchangeNow(g.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['group', g.id] });
      qc.invalidateQueries({ queryKey: ['myGift', g.id] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <>
      <Link to={`/groups/${g.id}/recipient`} className="tag flex items-center gap-4 transition hover:-translate-y-0.5">
        <div className="animate-float">
          <GiftBox size={76} />
        </div>
        <div>
          <div className="font-display text-[1.6rem] leading-tight font-semibold">{t('group.recipient')}</div>
          <div className="mt-1 text-sm text-ink/60">{t(g.mode === 'OFFICE' ? 'group.recipientHintOffice' : 'group.recipientHint')}</div>
        </div>
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <ChatTile to={`/groups/${g.id}/chat/recipient`} icon={<MessageCircle size={20} />} title={t('group.chatRecipient')} unread={g.chatUnread?.recipient} />
        <ChatTile to={`/groups/${g.id}/chat/santa`} icon={<VenetianMask size={20} />} title={t('group.chatSanta')} unread={g.chatUnread?.santa} />
      </div>

      <section className="card space-y-4">
        <div className="flex items-center gap-4">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full border border-candle/50 text-[#5ccfff]">
            {myGift?.received ? <PartyPopper size={22} /> : myGift?.purchased ? <PackageCheck size={22} /> : <Hourglass size={22} />}
          </span>
          <div>
            <h2 className="font-bold">{t('recipient.myGift')}</h2>
            <p className="text-sm text-ink/60">
              {myGift?.received ? t('recipient.received') : myGift?.purchased ? t('recipient.santaPurchased') : t('recipient.santaNotYet')}
            </p>
          </div>
        </div>
        {myGift?.mode === 'OFFICE' &&
          (myGift.pickupCode ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-white/[.04] p-4 text-center">
              <p className="text-sm text-ink/65">{t('office.yourGiftCode')}</p>
              <span className="code-chip">{myGift.pickupCode}</span>
              {myGift.place && (
                <p className="flex items-center gap-1.5 text-sm text-ink/70">
                  <MapPin size={15} aria-hidden className="text-candle" /> {myGift.place}
                </p>
              )}
            </div>
          ) : (
            <p className="flex gap-2 rounded-2xl bg-white/[.04] p-3 text-sm text-ink/65">
              <LockKeyhole size={16} aria-hidden className="mt-0.5 shrink-0 text-candle" />
              {t('office.codeLater')}
            </p>
          ))}
        {!myGift?.thanks && (
          <button
            className="btn-secondary w-full"
            aria-pressed={!!myGift?.received}
            onClick={() => received.mutate(!myGift?.received)}
          >
            {myGift?.received ? t('recipient.undoReceived') : t('recipient.markReceived')}
          </button>
        )}
        {(myGift?.received || myGift?.thanks) && (
          <div className="border-t border-ink/[.07] pt-4">
            <h3 className="mb-1 font-bold">{t('thanks.title')}</h3>
            {!myGift?.thanks && <p className="mb-3 text-sm text-ink/55">{t('thanks.hint')}</p>}
            <ThanksForm groupId={g.id} current={myGift?.thanks ?? null} />
          </div>
        )}
      </section>

      {g.mode === 'REMOTE' && <DeliveryTile groupId={g.id} />}

      {g.progress && <Progress p={g.progress} />}

      {g.canExchangeNow && (
        <section className="tag space-y-3 text-center">
          <div className="flex justify-center">
            <span className="grid size-14 place-items-center rounded-full border border-lantern/50 text-lantern">
              <Gift size={24} />
            </span>
          </div>
          <h2 className="font-display text-[1.5rem] font-semibold">{t('group.exchangeTitle')}</h2>
          <p className="text-sm text-ink/60">{t(g.mode === 'OFFICE' ? 'group.exchangeHintOffice' : 'group.exchangeHintRemote', { date: formatDate(g.exchangeAt) })}</p>
          <ErrorText error={exchange.error} />
          <button
            className="btn-secondary w-full text-base"
            disabled={exchange.isPending}
            onClick={() => confirm(t(g.mode === 'OFFICE' ? 'group.exchangeConfirmOffice' : 'group.exchangeConfirmRemote')) && exchange.mutate()}
          >
            <Gift size={18} aria-hidden /> {t('group.exchangeNow')}
          </button>
        </section>
      )}

      <ErrorText error={reveal.error} />
      {g.canReveal && (
        <button className="btn-primary w-full text-base" onClick={() => reveal.mutate()}>
          {t('group.revealNow')}
        </button>
      )}
      {g.status === 'REVEALED' && (
        <Link to={`/groups/${g.id}/reveal`} className="btn-primary w-full text-base">
          {t('group.showReveal')}
        </Link>
      )}
    </>
  );
}

function ChatTile({ to, icon, title, unread }: { to: string; icon: ReactNode; title: string; unread?: number }) {
  return (
    <Link to={to} className="relative flex flex-col gap-3 rounded-[18px] border border-white/12 bg-white/[.05] p-4 text-white transition hover:border-candle/50">
      <span aria-hidden className="grid size-10 place-items-center rounded-full border border-candle/40 text-candle">
        {icon}
      </span>
      <span className="leading-snug font-semibold">{title}</span>
      {!!unread && (
        <span className="absolute top-3 right-3 grid h-6 min-w-6 place-items-center rounded-full bg-candle px-1.5 text-xs font-bold text-night">{unread}</span>
      )}
    </Link>
  );
}

function Progress({ p }: { p: { total: number; purchased: number; received: number } }) {
  const { t } = useTranslation();
  return (
    <section className="card space-y-3">
      <h2 className="font-bold">{t('group.progressTitle')}</h2>
      <div className="flex flex-wrap gap-2" aria-hidden>
        {Array.from({ length: p.total }, (_, i) => (
          <span
            key={i}
            className={`grid size-9 place-items-center rounded-full border ${
              i < p.received ? 'border-candle bg-candle text-night' : i < p.purchased ? 'border-candle text-[#5ccfff]' : 'border-ink/15 text-ink/25'
            }`}
          >
            <Gift size={16} />
          </span>
        ))}
      </div>
      <p className="text-sm text-ink/65">{t('group.progress', p)}</p>
    </section>
  );
}

function DeliveryTile({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['delivery', 'me', groupId], queryFn: () => api.delivery.me(groupId) });
  const incoming = data?.incoming && data.incoming.status !== 'CANCELLED' ? data.incoming : null;
  return (
    <Link
      to={`/groups/${groupId}/delivery`}
      className="flex items-center gap-4 rounded-[18px] border border-white/12 bg-white/[.05] p-4 text-white transition hover:border-candle/50"
    >
      <span className="grid size-12 place-items-center rounded-full border border-candle/40 text-candle">
        <Truck size={22} />
      </span>
      <div className="mr-auto">
        <div className="font-bold">{incoming ? t('delivery.tileIncoming') : t('delivery.tileTitle')}</div>
        <div className="text-sm text-ice">
          {incoming
            ? `${t(`delivery.status.${incoming.status}`)} · ${incoming.trackingCode}`
            : data?.profile
              ? t('delivery.tileSaved', { city: data.profile.city })
              : t('delivery.tileHint')}
        </div>
      </div>
      <ChevronRight aria-hidden size={20} className="text-ice" />
    </Link>
  );
}
