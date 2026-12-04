import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Heart, Send, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import type { MyGift, Thanks } from '../api/types';
import { celebrate } from '../lib/effects';
import { compressImage } from '../lib/image';
import { ErrorText } from './ui';

export function ThanksForm({ groupId, current }: { groupId: string; current: Thanks | null }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(!current);
  const [text, setText] = useState(current?.text ?? '');
  const [photo, setPhoto] = useState<{ full: string; thumb: string } | null | undefined>(undefined);
  const [photoError, setPhotoError] = useState<unknown>(null);
  const shownPhoto = photo === undefined ? current?.photo : photo?.full;

  const send = useMutation({
    mutationFn: () =>
      api.gifts.thank(groupId, {
        text,
        ...(photo !== undefined ? { photo: photo?.full ?? null, thumb: photo?.thumb ?? null } : {}),
      }),
    onSuccess: (r: MyGift) => {
      if (!current) celebrate('small');
      qc.setQueryData(['myGift', groupId], r);
      setPhoto(undefined);
      setEditing(false);
    },
  });

  const pick = async (file: File) => {
    setPhotoError(null);
    try {
      const [full, thumb] = await Promise.all([
        compressImage(file, { maxSide: 1280, maxKb: 550 }),
        compressImage(file, { maxSide: 240, maxKb: 35, quality: 0.75 }),
      ]);
      setPhoto({ full, thumb });
    } catch (e) {
      setPhotoError(e);
    }
  };

  if (!editing && current) {
    return (
      <div className="space-y-3">
        <ThanksView thanks={current} />
        <button className="btn-secondary w-full" onClick={() => setEditing(true)}>
          {t('thanks.edit')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <textarea
        className="input"
        rows={3}
        maxLength={500}
        placeholder={t('thanks.placeholder')}
        aria-label={t('thanks.placeholder')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {shownPhoto ? (
        <div className="relative">
          <img src={shownPhoto} alt={t('thanks.photoAlt')} className="max-h-64 w-full rounded-xl object-cover" />
          <button
            className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-white/90 text-ink shadow"
            aria-label={t('thanks.removePhoto')}
            onClick={() => setPhoto(null)}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ) : (
        <button className="btn-secondary w-full" onClick={() => fileRef.current?.click()}>
          <Camera size={16} /> {t('thanks.addPhoto')}
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) pick(f);
          e.target.value = '';
        }}
      />
      <ErrorText error={photoError || send.error} />
      <button className="btn-primary w-full" disabled={!text.trim() || send.isPending} onClick={() => send.mutate()}>
        <Send size={16} /> {current ? t('common.save') : t('thanks.send')}
      </button>
    </div>
  );
}

export function ThanksView({ thanks, title }: { thanks: Thanks; title?: string }) {
  return (
    <figure className="space-y-3">
      {title && (
        <figcaption className="flex items-center gap-2 text-sm font-semibold text-[#5ccfff]">
          <Heart size={16} /> {title}
        </figcaption>
      )}
      {thanks.photo && <img src={thanks.photo} alt="" className="max-h-72 w-full rounded-xl object-cover" />}
      {thanks.text && <blockquote className="font-display text-[1.35rem] leading-snug text-ink/85">«{thanks.text}»</blockquote>}
    </figure>
  );
}
