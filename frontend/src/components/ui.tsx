import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import type { GroupStatus, PublicUser } from '../api/types';
import { avatarUrl } from '../lib/format';

export function Avatar({ user, size = 40 }: { user: PublicUser; size?: number }) {
  const src = avatarUrl(user);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;
  if (failed) {
    const hue = [...user.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
    const bg = ['#1f4a3c', '#6e1422', '#26386e', '#6b5426'][hue];
    return (
      <span
        style={{ width: size, height: size, fontSize: size * 0.42, background: bg }}
        className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold text-candle-light ring-1 ring-candle/40"
      >
        {user.name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      onError={() => setFailedSrc(src)}
      src={src!}
      alt={user.name}
      width={size}
      height={size}
      className="shrink-0 rounded-full bg-frost"
    />
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiError ? error.message : String(error);
  return <p className="rounded-xl border border-lantern/20 bg-lantern/[.07] px-4 py-2.5 text-sm font-medium text-lantern-dark">{msg}</p>;
}

export function Loading() {
  return (
    <div className="grid place-items-center py-16" role="status">
      <span className="animate-spin [animation-duration:3s]">
        <NorthStar size={40} />
      </span>
    </div>
  );
}

export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="mb-3 inline-flex items-center gap-1 rounded-full py-1 pr-3 text-sm font-semibold text-ice transition hover:text-white">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {t('common.back')}
    </Link>
  );
}

export const STATUS_DOT: Record<GroupStatus, string> = { OPEN: '#d9b26f', DRAWN: '#c75a6a', REVEALED: '#6fbf9c' };

export function StatusPill({ status }: { status: GroupStatus }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-ice">
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: STATUS_DOT[status], boxShadow: `0 0 6px ${STATUS_DOT[status]}` }} />
      {t(`status.${status}`)}
    </span>
  );
}

export function Chip({ icon, children, dark = false }: { icon: ReactNode; children: ReactNode; dark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${
        dark ? 'border border-white/12 bg-white/[.05] text-white/90' : 'bg-ink/[.05] text-ink/80'
      }`}
    >
      <span aria-hidden className={dark ? 'text-candle' : 'text-ink/50'}>
        {icon}
      </span>
      {children}
    </span>
  );
}

export function NorthStar({ size = 30, glow = true }: { size?: number; glow?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={glow ? { filter: 'drop-shadow(0 0 6px #f0d9a866)' } : undefined}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbeccb" />
          <stop offset="1" stopColor="#c9a05a" />
        </linearGradient>
      </defs>
      <path d="M20 0 L22.2 17.8 L40 20 L22.2 22.2 L20 40 L17.8 22.2 L0 20 L17.8 17.8 Z" fill={`url(#${id})`} />
      <path d="M20 8 L21.6 18.4 L32 20 L21.6 21.6 L20 32 L18.4 21.6 L8 20 L18.4 18.4 Z" fill={`url(#${id})`} transform="rotate(45 20 20)" />
    </svg>
  );
}

export function GiftBox({ size = 140, lidClass = '', boxClass = '' }: { size?: number; lidClass?: string; boxClass?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id={`box${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d1a2b" />
          <stop offset="1" stopColor="#4e0d19" />
        </linearGradient>
        <linearGradient id={`lid${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9a2236" />
          <stop offset="1" stopColor="#701527" />
        </linearGradient>
        <linearGradient id={`gold${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b88c45" />
          <stop offset=".5" stopColor="#f3dfb2" />
          <stop offset="1" stopColor="#b88c45" />
        </linearGradient>
      </defs>
      <g className={boxClass} style={{ transformBox: 'fill-box', transformOrigin: 'center bottom' }}>
        <rect x={22} y={60} width={96} height={72} rx={3} fill={`url(#box${id})`} />
        <rect x={27} y={65} width={86} height={62} rx={1.5} fill="none" stroke="#d9b26f" strokeOpacity={0.35} strokeWidth={0.8} />
        <rect x={65} y={60} width={10} height={72} fill={`url(#gold${id})`} />
      </g>
      <g className={lidClass} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
        <rect x={17} y={45} width={106} height={19} rx={2.5} fill={`url(#lid${id})`} />
        <rect x={17} y={62} width={106} height={2} fill="#3d0a14" opacity={0.5} />
        <rect x={65} y={45} width={10} height={19} fill={`url(#gold${id})`} />
        <g fill="none" stroke={`url(#gold${id})`} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M70 45 C60 30 42 24 40 34 C38 42 56 46 70 45 Z" />
          <path d="M70 45 C80 30 98 24 100 34 C102 42 84 46 70 45 Z" />
          <path d="M68 47 C64 54 58 58 52 60" />
          <path d="M72 47 C76 54 82 58 88 60" />
        </g>
        <rect x={65.5} y={40.5} width={9} height={9} rx={2} fill="#e9cc8f" />
      </g>
    </svg>
  );
}
