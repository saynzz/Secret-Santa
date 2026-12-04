import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Loader2, Plus, Sparkle, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { WishlistItem } from '../api/types';
import { BackLink, ErrorText, Loading } from '../components/ui';
import { formatMoney, safeHttpUrl } from '../lib/format';

const EMPTY = { title: '', comment: '', url: '', imageUrl: '', price: '', currency: '' };

export function WishlistPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const key = ['wishlist', id];
  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => api.wishlist.get(id) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const [item, setItem] = useState(EMPTY);
  const [meta, setMeta] = useState({ dontGift: '', sizes: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (data) setMeta({ dontGift: data.dontGift ?? '', sizes: data.sizes ?? '' });
  }, [data]);

  const preview = useMutation({
    mutationFn: (url: string) => api.linkPreview(url),
    onSuccess: (p) =>
      setItem((cur) => ({
        ...cur,
        url: p.url,
        title: p.title ?? cur.title,
        imageUrl: p.imageUrl ?? '',
        price: p.price != null ? String(p.price) : cur.price,
        currency: p.currency ?? '',
      })),
  });
  const tryPreview = (url: string) => {
    if (/^https?:\/\/\S+\.\S+/.test(url.trim())) preview.mutate(url.trim());
  };

  const add = useMutation({
    mutationFn: () =>
      api.wishlist.addItem(id, {
        title: item.title,
        comment: item.comment || null,
        url: item.url || null,
        imageUrl: item.imageUrl || null,
        price: item.price ? Number(item.price) : null,
        currency: item.currency || null,
      }),
    onSuccess: () => {
      setItem(EMPTY);
      preview.reset();
      refresh();
    },
  });
  const saveMeta = useMutation({
    mutationFn: () => api.wishlist.updateMeta(id, { dontGift: meta.dontGift || null, sizes: meta.sizes || null }),
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      refresh();
    },
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      <BackLink to={`/groups/${id}`} />
      <div>
        <h1 className="page-title">{t('wishlist.title')}</h1>
        <p className="page-sub">{t('wishlist.subtitle')}</p>
      </div>

      <section className="card space-y-2">
        <h2 className="font-bold">{t('wishlist.items')}</h2>
        {data?.items.length === 0 && <p className="text-ink/55">{t('wishlist.empty')}</p>}
        <ul className="space-y-2">
          {data?.items.map((i) => (
            <WishItem key={i.id} item={i} onRemove={() => api.wishlist.removeItem(id, i.id).then(refresh)} />
          ))}
        </ul>
      </section>

      <form
        className="card space-y-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <h2 className="font-bold">{t('wishlist.addTitle')}</h2>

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
              onBlur={(e) => !preview.data && !preview.isPending && tryPreview(e.target.value)}
            />
            {preview.isPending && (
              <Loader2 size={18} aria-label={t('common.loading')} className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-[#a8823f]" />
            )}
          </div>
          <p className="mt-1.5 text-xs text-ink/50">
            {preview.isSuccess ? t('wishlist.linkFilled', { site: preview.data.siteName }) : t('wishlist.linkHint')}
          </p>
        </div>
        {preview.isError && <ErrorText error={preview.error} />}

        <div className="flex gap-3">
          {item.imageUrl && (
            <img src={item.imageUrl} alt="" className="size-20 shrink-0 rounded-xl bg-white object-contain ring-1 ring-ink/10" onError={() => setItem({ ...item, imageUrl: '' })} />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <input className="input" required placeholder={t('wishlist.itemTitle')} aria-label={t('wishlist.itemTitle')} value={item.title} onChange={(e) => setItem({ ...item, title: e.target.value })} />
            <div className="flex gap-2">
              <input
                className="input"
                type="number"
                min={0}
                placeholder={t('wishlist.price')}
                aria-label={t('wishlist.price')}
                value={item.price}
                onChange={(e) => setItem({ ...item, price: e.target.value })}
              />
              {item.currency && <span className="self-center text-sm font-semibold text-ink/55">{item.currency}</span>}
            </div>
          </div>
        </div>
        <input className="input" placeholder={t('wishlist.comment')} aria-label={t('wishlist.comment')} value={item.comment} onChange={(e) => setItem({ ...item, comment: e.target.value })} />
        <ErrorText error={add.error} />
        <button className="btn-primary w-full" disabled={add.isPending || !item.title.trim()}>
          <Plus size={18} /> {t('wishlist.add')}
        </button>
      </form>

      <section className="card space-y-2">
        <label className="label" htmlFor="wdont">{t('wishlist.dontGift')}</label>
        <textarea id="wdont" className="input" rows={2} value={meta.dontGift} onChange={(e) => setMeta({ ...meta, dontGift: e.target.value })} />
        <label className="label" htmlFor="wsizes">{t('wishlist.sizes')}</label>
        <input id="wsizes" className="input" value={meta.sizes} onChange={(e) => setMeta({ ...meta, sizes: e.target.value })} />
        <ErrorText error={saveMeta.error} />
        <button className="btn-secondary w-full" onClick={() => saveMeta.mutate()}>
          {saved ? t('common.saved') : t('common.save')}
        </button>
      </section>
    </div>
  );
}

export function WishItem({ item: i, onRemove }: { item: WishlistItem; onRemove?: () => void }) {
  const { t } = useTranslation();
  const [imgOk, setImgOk] = useState(true);
  return (
    <li className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-ink/[.06]" style={{ animation: 'pop-in .35s ease-out' }}>
      {i.imageUrl && imgOk ? (
        <img src={i.imageUrl} alt="" loading="lazy" onError={() => setImgOk(false)} className="size-14 shrink-0 rounded-lg bg-white object-contain ring-1 ring-ink/[.06]" />
      ) : (
        <Sparkle aria-hidden size={18} className="mt-0.5 shrink-0 text-[#a8823f]" />
      )}
      <div className="min-w-0 flex-1">
        <div className="font-bold">{i.title}</div>
        {i.price != null && <div className="text-sm font-semibold text-spruce">{formatMoney(i.price, i.currency ?? 'KZT')}</div>}
        {i.comment && <div className="text-sm text-ink/60">{i.comment}</div>}
        {safeHttpUrl(i.url) && (
          <a href={safeHttpUrl(i.url)!} target="_blank" rel="noreferrer noopener" className="block truncate text-sm font-semibold text-lantern hover:underline">
            {new URL(i.url!).hostname.replace(/^www\./, '')}
          </a>
        )}
      </div>
      {onRemove && (
        <button aria-label={t('wishlist.remove')} className="grid size-8 shrink-0 place-items-center rounded-full text-ink/30 transition hover:bg-lantern/10 hover:text-lantern" onClick={onRemove}>
          <X size={16} />
        </button>
      )}
    </li>
  );
}
