import { useEffect, useState } from 'react';
import type { GroupStatus } from '../api/types';

export const STAGES = ['gather', 'draw', 'prepare', 'exchange', 'reveal'] as const;
export type Stage = (typeof STAGES)[number];

export interface StageInfo {
  current: number;
  target: Date | null;
  targetKey: 'untilDraw' | 'untilExchange' | 'drawSoon' | 'exchangeToday' | 'revealed';
}

export function stageOf(g: { status: GroupStatus; drawAt: string; exchangeAt: string }, now: number): StageInfo {
  const drawAt = new Date(g.drawAt);
  const exchangeAt = new Date(g.exchangeAt);
  if (g.status === 'REVEALED') return { current: 4, target: null, targetKey: 'revealed' };
  if (g.status === 'OPEN') {
    return drawAt.getTime() > now
      ? { current: 0, target: drawAt, targetKey: 'untilDraw' }
      : { current: 0, target: null, targetKey: 'drawSoon' };
  }
  return exchangeAt.getTime() > now
    ? { current: 2, target: exchangeAt, targetKey: 'untilExchange' }
    : { current: 3, target: null, targetKey: 'exchangeToday' };
}

export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function splitDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
