import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Loader2, Pencil, Plus, Sparkle, Star, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { WishlistItem } from '../api/types';
import { BackLink, ErrorText, Loading, Stamp } from '../components/ui';
import { formatMoney, safeHttpUrl } from '../lib/format';

const MAX_EXTRA_LINKS = 4;

type Draft = {
  title: string;
  comment: string;
  url: string;
  links: string[];
  imageUrl: string;
  price: string;
  priority: boolean;
};

const EMPTY: Draft = { title: '', comment: '', url: '', links: [], imageUrl: '', price: '', priority: false };

const fromItem = (i: WishlistItem): Draft => ({
  title: i.title,
  comment: i.comment ?? '',
  url: i.url ?? '',
  links: [...(i.links ?? [])],
  imageUrl: i.imageUrl ?? '',
  price: i.price != null ? String(i.price) : '',
  priority: i.priority,
});

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export function WishlistPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const key = ['wishlist', id];
  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => api.wishlist.get(id) });
  const { data: group } = useQuery({ queryKey: ['group', id], queryFn: () => api.groups.get(id) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const budget = group?.budget ?? 0;
  const currency = group?.currency ?? 'KZT';

  const [item, setItem] = useState<Draft>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [foreignPrice, setForeignPrice] = useState<string | null>(null);
  const [meta, setMeta] = useState({ dontGift: '', sizes: '', interests: '' });
  const [saved, setSaved] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (data) setMeta({ dontGift: data.dontGift ?? '', sizes: data.sizes ?? '', interests: data.interests ?? '' });
  }, [data]);

  const priceNum = item.price.trim() === '' ? null : Number(item.price);
  const overBudget = priceNum != null && budget > 0 && priceNum > budget;
  const share = priceNum != null && budget > 0 ? Math.min(priceNum / budget, 1) : 0;

  const preview = useMutation({
    mutationFn: (url: string) => api.linkPreview(url),
    onSuccess: (p) => {
      const sameCurrency = !p.currency || p.currency === currency;
      setForeignPrice(p.price != null && !sameCurrency ? formatMoney(p.price, p.currency!) : null);
      setItem((cur) => ({
        ...cur,
        url: p.url,
        title: p.title ?? cur.title,
        imageUrl: p.imageUrl ?? '',
        price: p.price != null && sameCurrency ? String(p.price) : cur.price,
      }));
    },
  });
  const tryPreview = (url: string) => {
    if (/^https?:\/\/\S+\.\S+/.test(url.trim())) preview.mutate(url.trim());
  };

  const reset = () => {
    setItem(EMPTY);
    setEditingId(null);
    setForeignPrice(null);
    preview.reset();
  };

  const payload = () => ({
    title: item.title.trim(),
    comment: item.comment.trim() || null,
    url: item.url.trim() || null,
    imageUrl: item.imageUrl || null,
    price: priceNum,
    links: item.links.map((l) => l.trim()).filter(Boolean),
    priority: item.priority,
  });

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
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      refresh();
    },
  });

  const startEdit = (i: WishlistItem) => {
    preview.reset();
    setForeignPrice(null);
    setEditingId(i.id);
    setItem(fromItem(i));
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const setLink = (n: number, v: string) => setItem((cur) => ({ ...cur, links: cur.links.map((l, k) => (k === n ? v : l)) }));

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
          if (!overBudget) save.mutate();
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

        <div>
          <label className="label" htmlFor="wurl">{t('wishlist.linkLabel')}</label>
          <div className="relative">
            <Link2 size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink/35" />
            <input
              id="wurl"
              className="input pr-10 pl-10"
              type="url"
              inputMode="url"
              placeholder="https://kaspi.kz/shop/p/…"
              value={item.url}
              onChange={(e) => setItem({ ...item, url: e.target.value })}
              onPaste={(e) => tryPreview(e.clipboardData.getData('text'))}
              onBlur={(e) => !editingId && !preview.data && !preview.isPending && tryPreview(e.target.value)}
            />
            {preview.isPending && (
              <Loader2 size={18} aria-label={t('common.loading')} className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-sky" />
            )}
          </div>
          <p className="mt-1.5 text-xs text-ink/50">
            {preview.isSuccess ? t('wishlist.linkFilled', { site: preview.data.siteName }) : t('wishlist.linkHint')}
          </p>
        </div>
        {preview.isError && <ErrorText error={preview.error} />}

        <div className="space-y-2">
          {item.links.map((l, n) => (
            <div key={n} className="flex gap-2">
              <input
                className="input"
                type="url"
                inputMode="url"
                placeholder="https://"
                aria-label={t('wishlist.extraLink', { n: n + 2 })}
                value={l}
                onChange={(e) => setLink(n, e.target.value)}
              />
              <button
                type="button"
                aria-label={t('wishlist.removeLink')}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-ink/40 ring-1 ring-white/10 transition hover:bg-lantern/10 hover:text-lantern"
                onClick={() => setItem({ ...item, links: item.links.filter((_, k) => k !== n) })}
              >
                <X size={16} />
              </button>
            </div>
          ))}
          {item.links.length < MAX_EXTRA_LINKS ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky hover:underline"
              onClick={() => setItem({ ...item, links: [...item.links, ''] })}
            >
              <Plus size={15} /> {t('wishlist.addLink')}
            </button>
          ) : (
            <p className="text-xs text-ink/50">{t('wishlist.linksLimit', { n: MAX_EXTRA_LINKS })}</p>
          )}
        </div>

        <div className="flex gap-3">
          {item.imageUrl && (
            <img
              src={item.imageUrl}
              alt=""
              className="size-20 shrink-0 rounded-xl bg-white object-contain ring-1 ring-ink/10"
              onError={() => setItem({ ...item, imageUrl: '' })}
            />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <input
              className="input"
              required
              maxLength={200}
              placeholder={t('wishlist.itemTitle')}
              aria-label={t('wishlist.itemTitle')}
              value={item.title}
              onChange={(e) => setItem({ ...item, title: e.target.value })}
            />
            <div className="relative">
              <input
                className="input pr-16"
                type="number"
                min={0}
                max={budget > 0 ? budget : undefined}
                step="any"
                placeholder={t('wishlist.price')}
                aria-label={t('wishlist.price')}
                aria-invalid={overBudget}
                aria-describedby="wbudget"
                value={item.price}
                onChange={(e) => setItem({ ...item, price: e.target.value })}
              />
              <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-ink/50">{currency}</span>
            </div>
          </div>
        </div>

        {budget > 0 && (
          <div id="wbudget" className="space-y-1.5" aria-live="polite">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${overBudget ? 100 : share * 100}%`,
                  background: overBudget ? 'var(--color-lantern)' : 'linear-gradient(90deg, var(--color-candle), var(--color-sky))',
                }}
              />
            </div>
            <p className={`text-xs ${overBudget ? 'font-semibold text-lantern' : 'text-ink/50'}`}>
              {overBudget
                ? t('wishlist.overBudget', { budget: formatMoney(budget, currency) })
                : priceNum != null
                  ? t('wishlist.budgetOf', { price: formatMoney(priceNum, currency), budget: formatMoney(budget, currency) })
                  : t('wishlist.budgetCap', { budget: formatMoney(budget, currency) })}
            </p>
            {foreignPrice && <p className="text-xs text-ink/50">{t('wishlist.otherCurrency', { price: foreignPrice, currency })}</p>}
          </div>
        )}

        <input
          className="input"
          maxLength={1000}
          placeholder={t('wishlist.comment')}
          aria-label={t('wishlist.comment')}
          value={item.comment}
          onChange={(e) => setItem({ ...item, comment: e.target.value })}
        />

        <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-white/[.04] p-3 ring-1 ring-white/10 transition has-[:checked]:bg-candle/[.08] has-[:checked]:ring-candle/40">
          <input type="checkbox" className="peer sr-only" checked={item.priority} onChange={(e) => setItem({ ...item, priority: e.target.checked })} />
          <Star size={20} aria-hidden className={item.priority ? 'fill-candle text-candle' : 'text-ink/40'} />
          <span className="min-w-0">
            <span className="block text-sm font-bold">{t('wishlist.priority')}</span>
            <span className="block text-xs text-ink/50">{t('wishlist.priorityHint')}</span>
          </span>
        </label>

        <ErrorText error={save.error} />
        <button className="btn-primary w-full" disabled={save.isPending || !item.title.trim() || overBudget}>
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
        <label className="label" htmlFor="winterests">{t('wishlist.interests')}</label>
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
        <label className="label pt-2" htmlFor="wdont">{t('wishlist.dontGift')}</label>
        <textarea id="wdont" className="input" rows={2} maxLength={1000} value={meta.dontGift} onChange={(e) => setMeta({ ...meta, dontGift: e.target.value })} />
        <label className="label" htmlFor="wsizes">{t('wishlist.sizes')}</label>
        <input id="wsizes" className="input" maxLength={200} value={meta.sizes} onChange={(e) => setMeta({ ...meta, sizes: e.target.value })} />
        <ErrorText error={saveMeta.error} />
        <button className="btn-secondary w-full" onClick={() => saveMeta.mutate()}>
          {saved ? t('common.saved') : t('common.save')}
        </button>
      </section>
    </div>
  );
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
  const links = [i.url, ...(i.links ?? [])].map((l) => safeHttpUrl(l)).filter((l): l is string => !!l);
  const over = i.price != null && budget > 0 && i.price > budget;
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
        {i.price != null && (
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span className={over ? 'text-lantern' : 'text-spruce'}>{formatMoney(i.price, i.currency ?? 'KZT')}</span>
            {over && <span className="rounded-full bg-lantern/15 px-2 py-0.5 text-[11px] font-bold text-lantern">{t('wishlist.overBudgetTag')}</span>}
          </div>
        )}
        {i.comment && <div className="text-sm break-words text-ink/60">{i.comment}</div>}
        {links.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {links.map((l) => (
              <a
                key={l}
                href={l}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/[.06] px-2.5 py-1 text-xs font-semibold text-lantern ring-1 ring-white/10 transition hover:bg-lantern/10"
              >
                <Link2 size={12} aria-hidden className="shrink-0" />
                <span className="truncate">{hostOf(l)}</span>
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
