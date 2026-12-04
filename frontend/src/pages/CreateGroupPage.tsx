import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Plane } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { GroupMode } from '../api/types';
import { BackLink, ErrorText } from '../components/ui';
import { fromLocalInput, toLocalInput } from '../lib/format';

const DAY = 86400_000;

export function CreateGroupPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    budget: '5000',
    currency: 'KZT',
    drawAt: toLocalInput(new Date(Date.now() + 3 * DAY)),
    exchangeAt: toLocalInput(new Date(Date.now() + 14 * DAY)),
    place: '',
  });
  const [mode, setMode] = useState<GroupMode>('OFFICE');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const m = useMutation({
    mutationFn: () =>
      api.groups.create({
        name: form.name,
        budget: Number(form.budget),
        currency: form.currency,
        drawAt: fromLocalInput(form.drawAt),
        exchangeAt: fromLocalInput(form.exchangeAt),
        mode,
        place: mode === 'OFFICE' && form.place.trim() ? form.place.trim() : null,
      }),
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['groups'] });
      nav(`/groups/${g.id}`);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };

  return (
    <>
      <BackLink to="/" />
      <h1 className="page-title mb-1">{t('create.title')}</h1>
      <p className="page-sub mb-5">{t('create.subtitle')}</p>
      <form onSubmit={submit} className="tag space-y-5">
        <fieldset>
          <legend className="label">{t('mode.title')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['OFFICE', 'REMOTE'] as const).map((m) => {
              const on = mode === m;
              const Icon = m === 'OFFICE' ? Building2 : Plane;
              return (
                <label
                  key={m}
                  className={`relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-4 transition ${
                    on ? 'border-sky/70 bg-sky/[.08] shadow-[0_0_0_3px_rgb(92_207_255_/_0.12)]' : 'border-white/12 bg-white/[.03] hover:border-white/25'
                  }`}
                >
                  <input type="radio" name="mode" value={m} checked={on} onChange={() => setMode(m)} className="sr-only" />
                  <span className="flex items-center gap-2 font-bold text-white">
                    <Icon size={18} aria-hidden className={on ? 'text-candle' : 'text-ice'} />
                    {t(m === 'OFFICE' ? 'mode.office' : 'mode.remote')}
                  </span>
                  <span className="text-sm text-ink/60">{t(m === 'OFFICE' ? 'mode.officeHint' : 'mode.remoteHint')}</span>
                  {on && (
                    <span className="absolute top-3 right-3 grid size-5 place-items-center rounded-full bg-candle text-night">
                      <Check size={13} strokeWidth={3} aria-hidden />
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div>
          <label className="label">{t('create.name')}</label>
          <input className="input" required placeholder={t('create.namePlaceholder')} value={form.name} onChange={set('name')} />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div>
            <label className="label">{t('create.budget')}</label>
            <input className="input" type="number" min={0} required value={form.budget} onChange={set('budget')} />
          </div>
          <div>
            <label className="label">{t('create.currency')}</label>
            <select className="input" value={form.currency} onChange={set('currency')}>
              {['KZT', 'RUB', 'USD', 'EUR'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="label">{t('create.drawAt')}</label>
            <input className="input" type="datetime-local" required value={form.drawAt} onChange={set('drawAt')} />
          </div>
          <div>
            <label className="label">{t('create.exchangeAt')}</label>
            <input className="input" type="datetime-local" required value={form.exchangeAt} onChange={set('exchangeAt')} />
          </div>
        </div>
        {mode === 'OFFICE' && (
          <div>
            <label className="label" htmlFor="place">{t('mode.place')}</label>
            <input id="place" className="input" maxLength={160} placeholder={t('mode.placePlaceholder')} value={form.place} onChange={set('place')} />
            <p className="mt-1.5 text-xs text-ink/50">{t('mode.placeHint')}</p>
          </div>
        )}
        <ErrorText error={m.error} />
        <button className="btn-primary w-full text-base" disabled={m.isPending}>{t('create.submit')}</button>
      </form>
    </>
  );
}
