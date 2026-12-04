import { Camera, Snowflake, Trash2 } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/endpoints';
import type { Locale } from '../api/types';
import { Avatar, ErrorText } from '../components/ui';
import { useAuth } from '../lib/auth';
import { flySanta, setFx, useFx } from '../lib/effects';
import { compressImage } from '../lib/image';

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { user, setUser, logout } = useAuth();
  const fx = useFx();
  const [name, setName] = useState(user?.name ?? '');
  const [tgOpened, setTgOpened] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = useMutation({ mutationFn: () => api.me.update({ name }), onSuccess: setUser });
  const setAvatar = useMutation({
    mutationFn: async (file: File | null) =>
      api.me.update({ avatarUrl: file ? await compressImage(file, { maxSide: 256, square: true, maxKb: 180 }) : null }),
    onSuccess: setUser,
  });
  const setLang = useMutation({ mutationFn: (locale: Locale) => api.me.update({ locale }), onSuccess: setUser });
  const tgLink = useMutation({
    mutationFn: api.me.telegramLink,
    onSuccess: ({ url }) => {
      window.open(url, '_blank');
      setTgOpened(true);
    },
  });
  const tgUnlink = useMutation({
    mutationFn: async () => {
      await api.me.telegramUnlink();
      return api.me.get();
    },
    onSuccess: setUser,
  });
  const del = useMutation({ mutationFn: api.me.delete, onSuccess: logout });

  if (!user) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <button
          className="group relative rounded-full p-0.5 ring-1 ring-candle"
          onClick={() => fileRef.current?.click()}
          aria-label={t('profile.changePhoto')}
        >
          <Avatar user={user} size={72} />
          <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full bg-candle text-night ring-2 ring-night">
            <Camera size={14} />
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setAvatar.mutate(f);
            e.target.value = '';
          }}
        />
        <div className="min-w-0">
          <h1 className="page-title truncate">{user.name}</h1>
          <p className="truncate text-ice">{user.email}</p>
        </div>
      </div>

      <section className="card space-y-3">
        <h2 className="font-bold">{t('profile.title')}</h2>
        <div>
          <label className="label" htmlFor="pname">{t('profile.name')}</label>
          <input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary flex-1" onClick={() => fileRef.current?.click()} disabled={setAvatar.isPending}>
            <Camera size={16} /> {setAvatar.isPending ? t('common.loading') : t('profile.changePhoto')}
          </button>
          {user.avatarUrl && (
            <button className="btn-secondary" onClick={() => setAvatar.mutate(null)} aria-label={t('profile.removePhoto')}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
        <ErrorText error={setAvatar.error || save.error} />
        <button className="btn-primary w-full" onClick={() => save.mutate()}>
          {save.isSuccess ? t('common.saved') : t('common.save')}
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">{t('profile.language')}</h2>
        <div className="grid grid-cols-3 gap-2">
          {(['ru', 'kk', 'en'] as const).map((l) => (
            <button
              key={l}
              aria-pressed={i18n.language === l}
              className={i18n.language === l ? 'btn-primary' : 'btn-secondary'}
              onClick={() => setLang.mutate(l)}
            >
              {{ ru: 'Русский', kk: 'Қазақша', en: 'English' }[l]}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <div className="flex items-start gap-3">
          <div className="mr-auto">
            <h2 className="font-bold">{t('profile.effects')}</h2>
            <p className="text-sm text-ink/55">{t('profile.effectsHint')}</p>
          </div>
          <Toggle
            on={fx}
            label={t('profile.effects')}
            onChange={(v) => {
              setFx(v);
              if (v) setTimeout(flySanta, 300);
            }}
          />
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">{t('profile.telegram')}</h2>
        <p className="text-sm text-ink/55">{t('profile.telegramHint')}</p>
        {user.telegramLinked ? (
          <div className="flex items-center gap-3">
            <span className="font-semibold text-spruce">{t('profile.telegramConnected')}</span>
            <button className="text-sm font-semibold text-ink/45 hover:text-lantern" onClick={() => tgUnlink.mutate()}>
              {t('profile.telegramDisconnect')}
            </button>
          </div>
        ) : (
          <>
            <button className="btn-secondary w-full" onClick={() => tgLink.mutate()}>
              {t('profile.telegramConnect')}
            </button>
            {tgOpened && <p className="text-sm text-ink/55">{t('profile.telegramAfter')}</p>}
          </>
        )}
        <ErrorText error={tgLink.error} />
      </section>

      <button className="btn-ghost w-full" onClick={logout}>
        {t('nav.logout')}
      </button>
      <button
        className="w-full py-2 text-sm font-medium text-ice/60 transition hover:text-[#ff9cc8]"
        onClick={() => confirm(t('profile.deleteConfirm')) && del.mutate()}
      >
        {t('profile.deleteAccount')}
      </button>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? 'bg-spruce' : 'bg-ink/20'}`}
    >
      <span className={`absolute top-1 left-1 grid size-6 place-items-center rounded-full bg-white text-xs shadow transition ${on ? 'translate-x-6' : ''}`}>
        {on ? <Snowflake size={13} className="text-spruce" /> : null}
      </span>
    </button>
  );
}
