import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Link2, Loader2, Pencil, Plus, Sparkle, Star, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { WishlistItem } from '../api/types';
import { BackLink, ErrorText, Loading, Stamp } from '../components/ui';
import { formatMoney, safeHttpUrl } from '../lib/format';

const MAX_SHOPS = 5;

type Offer = {
  key: number;
  url: string;
  price: string;
  state: 'idle' | 'loading' | 'ok' | 'fail';
  site: string | null;
  foreign: string | null;
};

type Draft = {
  title: string;
  comment: string;
  imageUrl: string;
  priority: boolean;
  offers: Offer[];
};

let seq = 0;
const offer = (url = '', price: number | null = null): Offer => ({
  key: ++seq,
  url,
  price: price != null ? String(price) : '',
  state: 'idle',
  site: null,
  foreign: null,
});

const emptyDraft = (): Draft => ({
  title: '',
  comment: '',
  imageUrl: '',
  priority: false,
  offers: [offer()],
});

const fromItem = (i: WishlistItem): Draft => ({
  title: i.title,
  comment: i.comment ?? '',
  imageUrl: i.imageUrl ?? '',
  priority: i.priority,
  offers: [offer(i.url ?? '', i.price), ...(i.links ?? []).map((l) => offer(l.url, l.price))],
});

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

const looksLikeUrl = (v: string) => /^https?:\/\/\S+\.\S+/.test(v.trim());
const num = (v: string) => (v.trim() === '' ? null : Number(v));

export function WishlistPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const nav = useNavigate();
  const key = ['wishlist', id];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => api.wishlist.get(id),
  });
  const { data: group } = useQuery({
    queryKey: ['group', id],
    queryFn: () => api.groups.get(id),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const budget = group?.budget ?? 0;
  const currency = group?.currency ?? 'KZT';

  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [meta, setMeta] = useState({ dontGift: '', sizes: '', interests: '' });
  const formRef = useRef<HTMLFormElement>(null);
  const requested = useRef(new Map<number, string>());

  useEffect(() => {
    if (data)
      setMeta({
        dontGift: data.dontGift ?? '',
        sizes: data.sizes ?? '',
        interests: data.interests ?? '',
      });
  }, [data]);

  const isOver = (p: number | null) => p != null && budget > 0 && p > budget;
  const prices = draft.offers.map((o) => num(o.price)).filter((p): p is number => p != null);
  const anyOver = prices.some(isOver);
  const top = prices.length ? Math.max(...prices) : null;
  const loading = draft.offers.some((o) => o.state === 'loading');

  const patchOffer = (k: number, patch: Partial<Offer>) =>
    setDraft((d) => ({
      ...d,
      offers: d.offers.map((o) => (o.key === k ? { ...o, ...patch } : o)),
    }));

  const fetchOffer = async (k: number, raw: string) => {
    const url = raw.trim();
    if (!looksLikeUrl(url) || requested.current.get(k) === url) return;
    requested.current.set(k, url);
    patchOffer(k, { state: 'loading', foreign: null });
    try {
      const p = await api.linkPreview(url);
      if (requested.current.get(k) !== url) return;
      const same = !p.currency || p.currency === currency;
      setDraft((d) => ({
        ...d,
        title: d.title.trim() ? d.title : (p.title ?? ''),
        imageUrl: d.imageUrl || (p.imageUrl ?? ''),
        offers: d.offers.map((o) =>
          o.key === k
            ? {
                ...o,
                url: p.url,
                state: 'ok',
                site: p.siteName,
                price: p.price != null && same ? String(p.price) : o.price,
                foreign: p.price != null && !same ? formatMoney(p.price, p.currency!) : null,
              }
            : o,
        ),
      }));
    } catch {
      if (requested.current.get(k) !== url) return;
      patchOffer(k, { state: 'fail', site: hostOf(url) });
    }
  };

  const reset = () => {
    requested.current.clear();
    setDraft(emptyDraft());
    setEditingId(null);
  };

  const payload = () => {
    const [main, ...rest] = draft.offers;
    return {
      title: draft.title.trim(),
      comment: draft.comment.trim() || null,
      imageUrl: draft.imageUrl || null,
      priority: draft.priority,
      url: main.url.trim() || null,
      price: num(main.price),
      links: rest.filter((o) => o.url.trim()).map((o) => ({ url: o.url.trim(), price: num(o.price) })),
    };
  };

  const save = useMutation({
    mutationFn: () => (editingId ? api.wishlist.updateItem(id, editingId, payload()) : api.wishlist.addItem(id, payload())),
    onSuccess: () => {
      reset();
      refresh();
    },
  });

  const togglePriority = useMutation({
    mutationFn: (i: WishlistItem) => api.wishlist.updateItem(id, i.id, { priority: !i.priority }),
    onSuccess: refresh,
  });

  const saveMeta = useMutation({
    mutationFn: () =>
      api.wishlist.updateMeta(id, {
        dontGift: meta.dontGift || null,
        sizes: meta.sizes || null,
        interests: meta.interests || null,
      }),
    onSuccess: async () => {
      await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['group', id] })]);
      nav(`/groups/${id}`);
    },
  });

  const startEdit = (i: WishlistItem) => {
    requested.current.clear();
    const d = fromItem(i);
    d.offers.forEach((o) => o.url && requested.current.set(o.key, o.url));
    setEditingId(i.id);
    setDraft(d);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      <BackLink to={`/groups/${id}`} />
      <div>
        <h1 className="page-title">{t('wishlist.title')}</h1>
        <p className="page-sub">{t('wishlist.subtitle')}</p>
      </div>

      <section className="letter space-y-3">
        <Stamp className="absolute top-4 right-4" />
        <h2 className="letter-greeting pr-20">{t('wishlist.greeting')}</h2>
        <p className="pr-20 text-sm text-ink/55">{t('wishlist.items')}</p>
        {data?.items.length === 0 && <p className="text-ink/55">{t('wishlist.empty')}</p>}
        <ul className="space-y-2">
          {data?.items.map((i) => (
            <WishItem
              key={i.id}
              item={i}
              budget={budget}
              editing={editingId === i.id}
              onEdit={() => startEdit(i)}
              onTogglePriority={() => togglePriority.mutate(i)}
              onRemove={() =>
                api.wishlist.removeItem(id, i.id).then(() => {
                  if (editingId === i.id) reset();
                  refresh();
                })
              }
            />
          ))}
        </ul>
      </section>

      <form
        ref={formRef}
        className="card scroll-mt-24 space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!anyOver) save.mutate();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">{editingId ? t('wishlist.editTitle') : t('wishlist.addTitle')}</h2>
          {editingId && (
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={reset}>
              {t('wishlist.cancelEdit')}
            </button>
          )}
        </div>

        <fieldset className="min-w-0 space-y-2.5">
          <legend className="label">{t('wishlist.whereToBuy')}</legend>
          <p className="-mt-1 text-xs text-ink/50">{t('wishlist.whereHint')}</p>
          {draft.offers.map((o, n) => {
            const over = isOver(num(o.price));
            return (
              <div
                key={o.key}
                className={`space-y-2 rounded-xl p-2.5 ring-1 transition ${over ? 'bg-lantern/[.06] ring-lantern/45' : 'bg-white/[.03] ring-white/10'}`}
              >
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Link2 size={17} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/35" />
                    <input
                      className="input pr-10 pl-10"
                      type="url"
                      inputMode="url"
                      placeholder={n === 0 ? 'https://kaspi.kz/shop/p/…' : 'https://'}
                      aria-label={t('wishlist.shopLink', { n: n + 1 })}
                      value={o.url}
                      onChange={(e) =>
                        patchOffer(o.key, {
                          url: e.target.value,
                          state: 'idle',
                          foreign: null,
                        })
                      }
                      onPaste={(e) => {
                        const v = e.clipboardData.getData('text');
                        if (looksLikeUrl(v)) setTimeout(() => fetchOffer(o.key, v));
                      }}
                      onBlur={(e) => fetchOffer(o.key, e.target.value)}
                    />
                    {o.state === 'loading' && (
                      <Loader2
                        size={17}
                        aria-label={t('wishlist.fetching')}
                        className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-sky"
                      />
                    )}
                    {o.state === 'ok' && (
                      <Check size={17} aria-hidden className="absolute top-1/2 right-3.5 -translate-y-1/2 text-spruce" />
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-36 shrink-0">
                    <input
                      className="input py-2 pr-14"
                      type="number"
                      min={0}
                      max={budget > 0 ? budget : undefined}
                      step="any"
                      placeholder={t('wishlist.price')}
                      aria-label={t('wishlist.shopPrice', { n: n + 1 })}
                      aria-invalid={over}
                      value={o.price}
                      onChange={(e) => patchOffer(o.key, { price: e.target.value })}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-semibold text-ink/50">
                      {currency}
                    </span>
                  </div>
                  {draft.offers.length > 1 && (
                    <button
                      type="button"
                      aria-label={t('wishlist.removeLink')}
                      className="ml-auto grid size-10 shrink-0 place-items-center rounded-xl text-ink/40 ring-1 ring-white/10 transition hover:bg-lantern/10 hover:text-lantern"
                      onClick={() => {
                        requested.current.delete(o.key);
                        setDraft((d) => ({
                          ...d,
                          offers: d.offers.filter((x) => x.key !== o.key),
                        }));
                      }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                <OfferNote o={o} over={over} />
              </div>
            );
          })}
          {draft.offers.length < MAX_SHOPS ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky hover:underline"
              onClick={() => setDraft((d) => ({ ...d, offers: [...d.offers, offer()] }))}
            >
              <Plus size={15} /> {t('wishlist.addLink')}
            </button>
          ) : (
            <p className="text-xs text-ink/50">{t('wishlist.linksLimit', { n: MAX_SHOPS })}</p>
          )}
        </fieldset>

        {budget > 0 && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${anyOver ? 100 : top != null ? Math.min(top / budget, 1) * 100 : 0}%`,
                  background: anyOver ? 'var(--color-lantern)' : 'linear-gradient(90deg, var(--color-candle), var(--color-sky))',
                }}
              />
            </div>
            <p className={`text-xs ${anyOver ? 'font-semibold text-lantern' : 'text-ink/50'}`}>
              {anyOver
                ? t('wishlist.overBudget', {
                    budget: formatMoney(budget, currency),
                  })
                : top != null
                  ? t('wishlist.budgetOf', {
                      price: formatMoney(top, currency),
                      budget: formatMoney(budget, currency),
                    })
                  : t('wishlist.budgetCap', {
                      budget: formatMoney(budget, currency),
                    })}
            </p>
          </div>
        )}

        <div className="flex gap-3">
          {draft.imageUrl && (
            <div className="relative shrink-0">
              <img
                src={draft.imageUrl}
                alt=""
                className="size-20 rounded-xl bg-white object-contain ring-1 ring-ink/10"
                onError={() => setDraft((d) => ({ ...d, imageUrl: '' }))}
              />
              <button
                type="button"
                aria-label={t('wishlist.removePhoto')}
                className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-night text-ink/70 ring-1 ring-white/20 hover:text-lantern"
                onClick={() => setDraft((d) => ({ ...d, imageUrl: '' }))}
              >
                <X size={12} />
              </button>
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <input
              className="input"
              required
              maxLength={200}
              placeholder={t('wishlist.itemTitle')}
              aria-label={t('wishlist.itemTitle')}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <input
              className="input"
              maxLength={1000}
              placeholder={t('wishlist.comment')}
              aria-label={t('wishlist.comment')}
              value={draft.comment}
              onChange={(e) => setDraft({ ...draft, comment: e.target.value })}
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-white/[.04] p-3 ring-1 ring-white/10 transition has-[:checked]:bg-candle/[.08] has-[:checked]:ring-candle/40">
          <input
            type="checkbox"
            className="sr-only"
            checked={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.checked })}
          />
          <Star size={20} aria-hidden className={draft.priority ? 'fill-candle text-candle' : 'text-ink/40'} />
          <span className="min-w-0">
            <span className="block text-sm font-bold">{t('wishlist.priority')}</span>
            <span className="block text-xs text-ink/50">{t('wishlist.priorityHint')}</span>
          </span>
        </label>

        <ErrorText error={save.error} />
        <button className="btn-primary w-full" disabled={save.isPending || loading || !draft.title.trim() || anyOver}>
          {editingId ? (
            t('wishlist.saveEdit')
          ) : (
            <>
              <Plus size={18} /> {t('wishlist.add')}
            </>
          )}
        </button>
      </form>

      <section className="card space-y-2">
        <label className="label" htmlFor="winterests">
          {t('wishlist.interests')}
        </label>
        <textarea
          id="winterests"
          className="input"
          rows={2}
          maxLength={1000}
          placeholder={t('wishlist.interestsPlaceholder')}
          value={meta.interests}
          onChange={(e) => setMeta({ ...meta, interests: e.target.value })}
        />
        <p className="text-xs text-ink/50">{t('wishlist.interestsHint')}</p>
        <label className="label pt-2" htmlFor="wdont">
          {t('wishlist.dontGift')}
        </label>
        <textarea
          id="wdont"
          className="input"
          rows={2}
          maxLength={1000}
          value={meta.dontGift}
          onChange={(e) => setMeta({ ...meta, dontGift: e.target.value })}
        />
        <label className="label" htmlFor="wsizes">
          {t('wishlist.sizes')}
        </label>
        <input
          id="wsizes"
          className="input"
          maxLength={200}
          value={meta.sizes}
          onChange={(e) => setMeta({ ...meta, sizes: e.target.value })}
        />
        <ErrorText error={saveMeta.error} />
        <button className="btn-primary mt-2 w-full" disabled={saveMeta.isPending} onClick={() => saveMeta.mutate()}>
          {saveMeta.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Check size={18} className="max-[360px]:hidden" aria-hidden />}
          {t('wishlist.saveAndBack')}
        </button>
      </section>
    </div>
  );
}

function OfferNote({ o, over }: { o: Offer; over: boolean }) {
  const { t } = useTranslation();
  if (over) return <p className="px-1 text-xs font-semibold text-lantern">{t('wishlist.rowOver')}</p>;
  if (o.state === 'loading') return <p className="px-1 text-xs text-ink/50">{t('wishlist.fetching')}</p>;
  if (o.state === 'fail') return <p className="px-1 text-xs text-ink/55">{t('wishlist.fetchFailed', { site: o.site })}</p>;
  if (o.state === 'ok' && o.foreign)
    return <p className="px-1 text-xs text-ink/55">{t('wishlist.otherCurrencyShort', { price: o.foreign })}</p>;
  if (o.state === 'ok') return <p className="truncate px-1 text-xs font-semibold text-spruce">{t('wishlist.fetched', { site: o.site })}</p>;
  if (o.url.trim() && looksLikeUrl(o.url)) return <p className="truncate px-1 text-xs text-ink/45">{hostOf(o.url)}</p>;
  return null;
}

export function WishItem({
  item: i,
  budget = 0,
  editing,
  onEdit,
  onRemove,
  onTogglePriority,
}: {
  item: WishlistItem;
  budget?: number;
  editing?: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
  onTogglePriority?: () => void;
}) {
  const { t } = useTranslation();
  const [imgOk, setImgOk] = useState(true);
  const cur = i.currency ?? 'KZT';
  const shops = [...(i.url ? [{ url: i.url, price: i.price }] : []), ...(i.links ?? [])].flatMap((l) => {
    const safe = safeHttpUrl(l.url);
    return safe ? [{ url: safe, price: l.price }] : [];
  });
  const prices = [i.price, ...(i.links ?? []).map((l) => l.price)].filter((p): p is number => p != null);
  const low = prices.length ? Math.min(...prices) : null;
  const several = new Set(prices).size > 1;
  const over = (p: number | null) => p != null && budget > 0 && p > budget;
  return (
    <li
      className={`flex items-start gap-3 rounded-xl p-3 ring-1 transition ${
        i.priority ? 'bg-candle/[.07] ring-candle/35' : 'bg-white/[.05] ring-white/10'
      } ${editing ? 'outline-2 outline-offset-2 outline-sky' : ''}`}
      style={{ animation: 'pop-in .35s ease-out' }}
    >
      {i.imageUrl && imgOk ? (
        <img
          src={i.imageUrl}
          alt=""
          loading="lazy"
          onError={() => setImgOk(false)}
          className="size-14 shrink-0 rounded-lg bg-white object-contain ring-1 ring-ink/[.06]"
        />
      ) : (
        <Sparkle aria-hidden size={18} className="mt-0.5 shrink-0 text-sky" />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold break-words">{i.title}</span>
          {i.priority && (
            <span className="inline-flex items-center gap-1 rounded-full bg-candle/15 px-2 py-0.5 text-[11px] font-bold text-candle-light">
              <Star size={11} aria-hidden className="fill-current" /> {t('wishlist.priority')}
            </span>
          )}
        </div>
        {low != null && (
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span className={over(low) ? 'text-lantern' : 'text-spruce'}>
              {several ? t('wishlist.fromPrice', { price: formatMoney(low, cur) }) : formatMoney(low, cur)}
            </span>
            {prices.some(over) && (
              <span className="rounded-full bg-lantern/15 px-2 py-0.5 text-[11px] font-bold text-lantern">
                {t('wishlist.overBudgetTag')}
              </span>
            )}
          </div>
        )}
        {i.comment && <div className="text-sm break-words text-ink/60">{i.comment}</div>}
        {shops.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {shops.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/[.06] px-2.5 py-1 text-xs font-semibold ring-1 ring-white/10 transition hover:bg-lantern/10"
              >
                <Link2 size={12} aria-hidden className="shrink-0 text-lantern" />
                <span className="truncate text-lantern">{hostOf(s.url)}</span>
                {s.price != null && (
                  <span className={`shrink-0 ${over(s.price) ? 'text-lantern' : 'text-ink/75'}`}>{formatMoney(s.price, cur)}</span>
                )}
              </a>
            ))}
          </div>
        )}
      </div>
      {(onEdit || onRemove || onTogglePriority) && (
        <div className="-mr-1 flex shrink-0 flex-col items-center gap-0.5 sm:flex-row">
          {onTogglePriority && (
            <button
              type="button"
              aria-pressed={i.priority}
              aria-label={t('wishlist.priority')}
              title={t('wishlist.priority')}
              className={`grid size-8 place-items-center rounded-full transition hover:bg-candle/10 ${i.priority ? 'text-candle' : 'text-ink/30 hover:text-candle'}`}
              onClick={onTogglePriority}
            >
              <Star size={16} className={i.priority ? 'fill-current' : ''} />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              aria-label={t('wishlist.edit')}
              title={t('wishlist.edit')}
              className="grid size-8 place-items-center rounded-full text-ink/30 transition hover:bg-sky/10 hover:text-sky"
              onClick={onEdit}
            >
              <Pencil size={15} />
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={t('wishlist.remove')}
              title={t('wishlist.remove')}
              className="grid size-8 place-items-center rounded-full text-ink/30 transition hover:bg-lantern/10 hover:text-lantern"
              onClick={onRemove}
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}
    </li>
  );
}
