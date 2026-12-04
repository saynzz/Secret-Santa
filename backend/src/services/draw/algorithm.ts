import { randomInt } from 'node:crypto';

export type Rng = () => number;

export const cryptoRng: Rng = () => randomInt(0, 2 ** 47) / 2 ** 47;

export type DrawFailureCode = 'TOO_FEW_PARTICIPANTS' | 'IMPOSSIBLE';

export type DrawResult =
  | { ok: true; pairs: Map<string, string>; mode: 'cycle' | 'matching' }
  | {
      ok: false;
      code: DrawFailureCode;
      blockedGivers: string[];
      availableReceivers: string[];
    };

export interface DrawOptions {
  rng?: Rng;
  cycleStepBudget?: number;
}

export const MIN_PARTICIPANTS = 3;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function draw(
  participants: string[],
  exclusions: Array<[string, string]>,
  options: DrawOptions = {},
): DrawResult {
  const rng = options.rng ?? cryptoRng;
  const budget = options.cycleStepBudget ?? 200_000;
  const people = Array.from(new Set(participants));
  const n = people.length;

  if (n < MIN_PARTICIPANTS) {
    return { ok: false, code: 'TOO_FEW_PARTICIPANTS', blockedGivers: [], availableReceivers: [] };
  }

  const forbidden = new Set(exclusions.map(([a, b]) => pairKey(a, b)));
  const allowed = (giver: string, receiver: string) =>
    giver !== receiver && !forbidden.has(pairKey(giver, receiver));

  const cycle = findCycle(people, allowed, rng, budget);
  if (cycle) {
    const pairs = new Map<string, string>();
    for (let i = 0; i < cycle.length; i++) pairs.set(cycle[i], cycle[(i + 1) % cycle.length]);
    return { ok: true, pairs, mode: 'cycle' };
  }

  const adj = new Map<string, string[]>();
  for (const g of people) adj.set(g, shuffle(people.filter((r) => allowed(g, r)), rng));

  const matchOfReceiver = new Map<string, string>();
  const tryKuhn = (g: string, seen: Set<string>): boolean => {
    for (const r of adj.get(g)!) {
      if (seen.has(r)) continue;
      seen.add(r);
      const other = matchOfReceiver.get(r);
      if (other === undefined || tryKuhn(other, seen)) {
        matchOfReceiver.set(r, g);
        return true;
      }
    }
    return false;
  };

  let firstUnmatched: string | null = null;
  for (const g of shuffle(people, rng)) {
    if (!tryKuhn(g, new Set())) {
      firstUnmatched = g;
      break;
    }
  }

  if (firstUnmatched === null) {
    const pairs = new Map<string, string>();
    for (const [r, g] of matchOfReceiver) pairs.set(g, r);
    return { ok: true, pairs, mode: 'matching' };
  }

  const S = new Set<string>([firstUnmatched]);
  const NS = new Set<string>();
  const queue = [firstUnmatched];
  while (queue.length) {
    const g = queue.shift()!;
    for (const r of adj.get(g)!) {
      if (NS.has(r)) continue;
      NS.add(r);
      const mg = matchOfReceiver.get(r);
      if (mg !== undefined && !S.has(mg)) {
        S.add(mg);
        queue.push(mg);
      }
    }
  }

  return {
    ok: false,
    code: 'IMPOSSIBLE',
    blockedGivers: [...S].sort(),
    availableReceivers: [...NS].sort(),
  };
}

function findCycle(
  people: string[],
  allowed: (g: string, r: string) => boolean,
  rng: Rng,
  budget: number,
): string[] | null {
  const order = shuffle(people, rng);
  const start = order[0];
  const n = order.length;
  const path = [start];
  const used = new Set([start]);
  let steps = 0;

  const dfs = (): boolean => {
    if (++steps > budget) return false;
    const last = path[path.length - 1];
    if (path.length === n) return allowed(last, start);
    for (const next of shuffle(order, rng)) {
      if (used.has(next) || !allowed(last, next)) continue;
      used.add(next);
      path.push(next);
      if (dfs()) return true;
      path.pop();
      used.delete(next);
      if (steps > budget) return false;
    }
    return false;
  };

  return dfs() ? path : null;
}

export function validatePairs(
  participants: string[],
  exclusions: Array<[string, string]>,
  pairs: Map<string, string>,
): string[] {
  const errors: string[] = [];
  const forbidden = new Set(exclusions.map(([a, b]) => pairKey(a, b)));
  const set = new Set(participants);
  if (pairs.size !== set.size) errors.push(`pairs=${pairs.size}, participants=${set.size}`);
  const receivers = new Set<string>();
  for (const [g, r] of pairs) {
    if (!set.has(g) || !set.has(r)) errors.push(`unknown ${g}->${r}`);
    if (g === r) errors.push(`self ${g}`);
    if (forbidden.has(pairKey(g, r))) errors.push(`excluded ${g}->${r}`);
    if (receivers.has(r)) errors.push(`receiver twice ${r}`);
    receivers.add(r);
  }
  for (const p of set) if (!pairs.has(p)) errors.push(`no gift from ${p}`);
  return errors;
}

export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
