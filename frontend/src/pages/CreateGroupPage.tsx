import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/endpoints';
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
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const m = useMutation({
    mutationFn: () =>
      api.groups.create({
        name: form.name,
        budget: Number(form.budget),
        currency: form.currency,
        drawAt: fromLocalInput(form.drawAt),
        exchangeAt: fromLocalInput(form.exchangeAt),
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
      <form onSubmit={submit} className="tag space-y-4">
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
        <ErrorText error={m.error} />
        <button className="btn-primary w-full text-base" disabled={m.isPending}>{t('create.submit')}</button>
      </form>
    </>
  );
}
