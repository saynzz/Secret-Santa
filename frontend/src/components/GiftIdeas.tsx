import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import { formatMoney } from '../lib/format';
import { ErrorText } from './ui';

const SHOPS = [
  { name: 'Kaspi', url: (q: string) => `https://kaspi.kz/shop/search/?text=${encodeURIComponent(q)}` },
  { name: 'Wildberries', url: (q: string) => `https://www.wildberries.kz/catalog/0/search.aspx?search=${encodeURIComponent(q)}` },
  { name: 'Ozon', url: (q: string) => `https://ozon.kz/search/?text=${encodeURIComponent(q)}` },
];

export function GiftIdeas({ groupId, currency }: { groupId: string; currency: string }) {
  const { t } = useTranslation();
  const [hint, setHint] = useState('');
  const [useChat, setUseChat] = useState(true);
  const m = useMutation({ mutationFn: () => api.gifts.ideas(groupId, { hint: hint || undefined, useChat }) });

  return (
    <section className="card space-y-3">
      <div>
        <h2 className="flex items-center gap-2 font-bold"><Sparkles size={18} className="text-[#5ccfff]" /> {t('ideas.title')}</h2>
        <p className="text-sm text-ink/55">{t('ideas.subtitle')}</p>
      </div>
      <textarea
        className="input"
        rows={2}
        maxLength={500}
        placeholder={t('ideas.hintPlaceholder')}
        value={hint}
        onChange={(e) => setHint(e.target.value)}
      />
      <label className="flex items-center gap-2 text-sm font-semibold text-ink/65">
        <input type="checkbox" className="size-4 accent-lantern" checked={useChat} onChange={(e) => setUseChat(e.target.checked)} />
        {t('ideas.useChat')}
      </label>
      <button className="btn-primary w-full" onClick={() => m.mutate()} disabled={m.isPending}>
        {m.isPending ? t('ideas.loading') : m.data ? t('ideas.again') : t('ideas.button')}
      </button>
      <ErrorText error={m.error} />

      {m.data?.source === 'fallback' && <p className="text-xs text-ink/45">{t('ideas.fallbackNote')}</p>}
      <div className="space-y-2">
        {m.data?.ideas.map((idea, i) => (
          <div key={i} className="rounded-2xl bg-white/[.05] p-3.5 ring-1 ring-white/10" style={{ animation: `pop-in .4s ease-out ${i * 0.08}s both` }}>
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold">{idea.title}</div>
              {idea.approxPrice != null && (
                <div className="shrink-0 text-sm font-bold text-spruce">~{formatMoney(idea.approxPrice, currency)}</div>
              )}
            </div>
            {idea.why && <p className="text-sm text-ink/65">{idea.why}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {SHOPS.map((s) => (
                <a
                  key={s.name}
                  href={s.url(idea.searchQuery)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75 transition hover:border-candle hover:text-ink"
                >
                  {s.name} <ArrowUpRight size={12} />
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
