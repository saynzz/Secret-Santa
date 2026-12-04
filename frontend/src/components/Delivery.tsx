import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardCheck, Home, Lock, MapPin, PackageOpen, Send, Truck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import type { DeliveryAddress, ParcelSize, ShipmentStatus } from '../api/types';
import { celebrate } from '../lib/effects';
import { ErrorText } from './ui';

const STEPS = [
  { status: 'REQUESTED', icon: ClipboardCheck },
  { status: 'PICKED_UP', icon: PackageOpen },
  { status: 'IN_TRANSIT', icon: Truck },
  { status: 'DELIVERED', icon: Home },
] as const;

export function ShipmentTracker({ status, code, codeLabel }: { status: ShipmentStatus; code: string; codeLabel: string }) {
  const { t } = useTranslation();
  if (status === 'CANCELLED') {
    return <p className="rounded-xl bg-white/[.05] px-4 py-3 text-sm text-ink/70">{t('delivery.cancelled', { code })}</p>;
  }
  const current = STEPS.findIndex((s) => s.status === status);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="text-ink/55">{codeLabel}</span>
        <code className="font-bold tracking-wider tabular-nums">{code}</code>
      </div>
      <ol className="grid grid-cols-4 gap-1">
        {STEPS.map((s, i) => {
          const done = i <= current;
          const Icon = s.icon;
          return (
            <li key={s.status} className="flex flex-col items-center gap-1.5 text-center">
              <span
                className={`grid size-10 place-items-center rounded-full border transition ${
                  done ? 'border-candle bg-candle text-night' : 'border-white/15 text-ink/30'
                } ${i === current && s.status !== 'DELIVERED' ? 'ring-4 ring-candle/25' : ''}`}
              >
                <Icon size={18} />
              </span>
              <span className={`text-[11px] leading-tight ${done ? 'font-semibold text-ink' : 'text-ink/45'}`}>
                {t(`delivery.status.${s.status}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const EMPTY: DeliveryAddress = { fullName: '', phone: '', city: '', address: '', comment: '' };

function AddressFields({ value, onChange, idPrefix }: { value: DeliveryAddress; onChange: (v: DeliveryAddress) => void; idPrefix: string }) {
  const { t } = useTranslation();
  const set = (k: keyof DeliveryAddress) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${idPrefix}-name`}>{t('delivery.fullName')}</label>
          <input id={`${idPrefix}-name`} className="input" required autoComplete="name" value={value.fullName} onChange={set('fullName')} />
        </div>
        <div>
          <label className="label" htmlFor={`${idPrefix}-phone`}>{t('delivery.phone')}</label>
          <input id={`${idPrefix}-phone`} className="input" required type="tel" autoComplete="tel" placeholder="+7 700 000 00 00" value={value.phone} onChange={set('phone')} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-city`}>{t('delivery.city')}</label>
        <input id={`${idPrefix}-city`} className="input" required autoComplete="address-level2" value={value.city} onChange={set('city')} />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-addr`}>{t('delivery.address')}</label>
        <input id={`${idPrefix}-addr`} className="input" required autoComplete="street-address" placeholder={t('delivery.addressPlaceholder')} value={value.address} onChange={set('address')} />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-comment`}>{t('delivery.comment')}</label>
        <input id={`${idPrefix}-comment`} className="input" value={value.comment ?? ''} onChange={set('comment')} />
      </div>
    </div>
  );
}

function PrivacyNote({ children }: { children: string }) {
  return (
    <p className="flex gap-2.5 rounded-xl bg-spruce/[.08] px-3.5 py-3 text-sm text-spruce">
      <Lock size={16} className="mt-0.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

export function MyDeliveryCard({ groupId }: { groupId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const key = ['delivery', 'me', groupId];
  const { data } = useQuery({ queryKey: key, queryFn: () => api.delivery.me(groupId) });
  const [form, setForm] = useState<DeliveryAddress | null>(null);
  const editing = form !== null;
  const locked = Boolean(data?.incoming && ['REQUESTED', 'PICKED_UP', 'IN_TRANSIT'].includes(data.incoming.status));

  const save = useMutation({
    mutationFn: (v: DeliveryAddress) => api.delivery.saveMe(groupId, { ...v, comment: v.comment || null }),
    onSuccess: () => {
      setForm(null);
      qc.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.delivery.deleteMe(groupId),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return (
    <div className="space-y-4">
      {data?.incoming && (
        <section className="tag space-y-4">
          <h2 className="font-display text-[1.6rem] leading-tight font-semibold">{t('delivery.incomingTitle')}</h2>
          <ShipmentTracker status={data.incoming.status} code={data.incoming.trackingCode} codeLabel={t('delivery.tracking')} />
          {data.incoming.status === 'DELIVERED' && <p className="text-sm text-ink/60">{t('delivery.deliveredHint')}</p>}
        </section>
      )}

      <section className="card space-y-4">
        <div>
          <h2 className="font-bold">{t('delivery.myAddressTitle')}</h2>
          <p className="mt-1 text-sm text-ink/55">{t('delivery.myAddressHint')}</p>
        </div>
        <PrivacyNote>{t('delivery.privacyReceiver')}</PrivacyNote>

        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              save.mutate(form!);
            }}
          >
            <AddressFields value={form!} onChange={setForm} idPrefix="me" />
            <ErrorText error={save.error} />
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={save.isPending}>
                <Check size={16} /> {t('common.save')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setForm(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        ) : data?.profile ? (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-xl bg-white/[.05] p-3.5 ring-1 ring-white/10">
              <MapPin size={18} className="mt-0.5 shrink-0 text-[#5ccfff]" aria-hidden />
              <div className="text-sm">
                <div className="font-semibold">{data.profile.fullName}, {data.profile.phone}</div>
                <div className="text-ink/70">{data.profile.city}, {data.profile.address}</div>
                {data.profile.comment && <div className="text-ink/50">{data.profile.comment}</div>}
              </div>
            </div>
            {locked ? (
              <p className="text-sm text-ink/55">{t('delivery.lockedHint')}</p>
            ) : (
              <div className="flex gap-2">
                <button className="btn-secondary flex-1" onClick={() => setForm({ ...data.profile!, comment: data.profile!.comment ?? '' })}>
                  {t('delivery.edit')}
                </button>
                <button className="btn-secondary" aria-label={t('delivery.remove')} onClick={() => confirm(t('delivery.removeConfirm')) && remove.mutate()}>
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <button className="btn-primary w-full" onClick={() => setForm(EMPTY)}>
            <MapPin size={16} /> {t('delivery.addAddress')}
          </button>
        )}
      </section>
    </div>
  );
}

export function SendGiftCard({ groupId, receiverName }: { groupId: string; receiverName: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const key = ['delivery', 'recipient', groupId];
  const { data } = useQuery({ queryKey: key, queryFn: () => api.delivery.recipient(groupId) });
  const [choosing, setChoosing] = useState(false);
  const [parcel, setParcel] = useState<ParcelSize>('M');
  const [asked, setAsked] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ['recipient', groupId] });
  };

  const ask = useMutation({ mutationFn: () => api.delivery.ask(groupId), onSuccess: () => setAsked(true) });
  const ship = useMutation({
    mutationFn: () => api.delivery.ship(groupId, parcel),
    onSuccess: () => {
      setChoosing(false);
      celebrate('small');
      refresh();
    },
  });
  const cancel = useMutation({ mutationFn: () => api.delivery.cancel(groupId), onSuccess: refresh });

  if (!data) return null;
  const sh = data.shipment;
  const active = sh && sh.status !== 'CANCELLED';

  return (
    <section className="card space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full border border-candle/50 text-[#5ccfff]">
          <Truck size={20} />
        </span>
        <div>
          <h2 className="font-bold">{t('delivery.sendTitle')}</h2>
          <p className="text-sm text-ink/55">
            {data.available ? t('delivery.receiverCity', { name: receiverName, city: data.city }) : t('delivery.noAddress', { name: receiverName })}
          </p>
        </div>
      </div>

      {active ? (
        <>
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/[.04] p-4 text-center">
            <p className="text-sm text-ink/65">{t('delivery.dropOffCode')}</p>
            <span className="code-chip text-[1.7rem]">{sh.dropOffCode}</span>
            {sh.status === 'REQUESTED' && (
              <ol className="w-full space-y-2 text-left text-sm">
                {(['pack', 'bring', 'say'] as const).map((step, i) => (
                  <li key={step} className="flex gap-3 rounded-xl bg-white/[.04] p-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-candle/15 text-xs font-bold text-candle">{i + 1}</span>
                    <span>{t(`delivery.dropSteps.${step}`, { carrier: sh.carrier, code: sh.dropOffCode })}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <ShipmentTracker status={sh.status} code={sh.dropOffCode} codeLabel={t('delivery.dropOffCodeShort')} />
          {sh.status === 'REQUESTED' && (
            <button className="w-full text-sm font-semibold text-ink/50 hover:text-lantern" onClick={() => cancel.mutate()}>
              {t('delivery.cancel')}
            </button>
          )}
          <ErrorText error={cancel.error} />
        </>
      ) : !data.available ? (
        <>
          <button className="btn-secondary w-full" disabled={asked || ask.isPending} onClick={() => ask.mutate()}>
            {asked ? <Check size={16} /> : <Send size={16} />} {asked ? t('delivery.asked') : t('delivery.ask')}
          </button>
          <p className="text-xs text-ink/45">{t('delivery.askHint')}</p>
        </>
      ) : choosing ? (
        <form
          className="space-y-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            ship.mutate();
          }}
        >
          <PrivacyNote>{t('delivery.privacyBooking', { carrier: data.carrier })}</PrivacyNote>
          <div>
            <span className="label">{t('delivery.parcel')}</span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup">
              {(['S', 'M', 'L'] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  role="radio"
                  aria-checked={parcel === p}
                  onClick={() => setParcel(p)}
                  className={parcel === p ? 'btn-primary' : 'btn-secondary'}
                >
                  {t(`delivery.parcel${p}`)}
                </button>
              ))}
            </div>
          </div>
          <ErrorText error={ship.error} />
          <button className="btn-primary w-full" disabled={ship.isPending}>
            <Truck size={16} /> {t('delivery.book')}
          </button>
          <button type="button" className="w-full text-sm font-semibold text-ink/50" onClick={() => setChoosing(false)}>
            {t('common.cancel')}
          </button>
        </form>
      ) : (
        <>
          {sh?.status === 'CANCELLED' && <ShipmentTracker status={sh.status} code={sh.dropOffCode} codeLabel={t('delivery.dropOffCodeShort')} />}
          <button className="btn-primary w-full" onClick={() => setChoosing(true)}>
            <Truck size={16} /> {t('delivery.shipAnon')}
          </button>
        </>
      )}
    </section>
  );
}
