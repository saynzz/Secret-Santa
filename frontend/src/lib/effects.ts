import { useSyncExternalStore } from 'react';

const KEY = 'santa_fx';
const listeners = new Set<() => void>();

export function getFx(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v === '1';
  } catch {
  }
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setFx(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
  }
  listeners.forEach((l) => l());
}

export function useFx(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getFx,
  );
}

export const SANTA_EVENT = 'santa:fly';
export const flySanta = () => window.dispatchEvent(new Event(SANTA_EVENT));

const COLORS = ['#f3dfb2', '#d9b26f', '#c49a52', '#ffffff', '#fff4dc'];

export async function celebrate(strength: 'big' | 'small' = 'big') {
  if (!getFx()) return;
  const confetti = (await import('canvas-confetti')).default;
  const flake = confetti.shapeFromText({ text: '❄', scalar: 1.4, color: '#ffffff' });
  const base = {
    colors: COLORS,
    shapes: ['circle', 'circle', 'star', flake] as confetti.Shape[],
    scalar: 0.9,
    gravity: 0.7,
    drift: 0.3,
    disableForReducedMotion: true,
    zIndex: 60,
    ticks: 260,
  };
  if (strength === 'small') {
    confetti({ ...base, particleCount: 60, spread: 70, origin: { y: 0.6 } });
    return;
  }
  confetti({ ...base, particleCount: 70, angle: 60, spread: 65, origin: { x: 0, y: 0.75 } });
  confetti({ ...base, particleCount: 70, angle: 120, spread: 65, origin: { x: 1, y: 0.75 } });
  setTimeout(() => confetti({ ...base, particleCount: 90, spread: 100, startVelocity: 35, origin: { y: 0.35 } }), 250);
}
