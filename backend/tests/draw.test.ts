import { describe, expect, it } from 'vitest';
import { cryptoRng, draw, seededRng, validatePairs } from '../src/services/draw/algorithm.js';

const people = (n: number) => Array.from({ length: n }, (_, i) => `u${String(i).padStart(3, '0')}`);

function expectValid(ps: string[], ex: Array<[string, string]>, seed = 1) {
  const res = draw(ps, ex, { rng: seededRng(seed) });
  expect(res.ok).toBe(true);
  if (!res.ok) return res;
  expect(validatePairs(ps, ex, res.pairs)).toEqual([]);
  return res;
}

describe('жеребьёвка: базовые свойства', () => {
  it('3 человека без исключений', () => {
    expectValid(['a', 'b', 'c'], []);
  });

  it('никто не дарит себе, каждый дарит и получает ровно один раз (1000 прогонов)', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const ps = people(3 + (seed % 12));
      expectValid(ps, [], seed);
    }
  });

  it('без исключений получается один общий круг', () => {
    const ps = people(10);
    const res = expectValid(ps, []);
    if (!res.ok) return;
    expect(res.mode).toBe('cycle');
    let cur = ps[0];
    const seen = new Set<string>();
    for (let i = 0; i < ps.length; i++) {
      seen.add(cur);
      cur = res.pairs.get(cur)!;
    }
    expect(cur).toBe(ps[0]);
    expect(seen.size).toBe(ps.length);
  });

  it('дубликаты участников игнорируются', () => {
    expectValid(['a', 'b', 'c', 'a'], []);
  });

  it('результат случайный: разные seed дают разные пары', () => {
    const ps = people(8);
    const results = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const r = draw(ps, [], { rng: seededRng(seed) });
      if (r.ok) results.add(JSON.stringify([...r.pairs.entries()].sort()));
    }
    expect(results.size).toBeGreaterThan(10);
  });
});

describe('жеребьёвка: исключения', () => {
  it('исключение симметрично: ни a→b, ни b→a', () => {
    const ps = people(6);
    const ex: Array<[string, string]> = [[ps[0], ps[1]]];
    for (let seed = 0; seed < 300; seed++) {
      const r = expectValid(ps, ex, seed);
      if (!r.ok) continue;
      expect(r.pairs.get(ps[0])).not.toBe(ps[1]);
      expect(r.pairs.get(ps[1])).not.toBe(ps[0]);
    }
  });

  it('две семьи по двое в группе из 4', () => {
    expectValid(['a', 'b', 'c', 'd'], [['a', 'b'], ['c', 'd']]);
  });

  it('семья из трёх человек (все исключены между собой) в группе из 6', () => {
    const ex: Array<[string, string]> = [['a', 'b'], ['b', 'c'], ['a', 'c']];
    for (let seed = 0; seed < 200; seed++) expectValid(['a', 'b', 'c', 'd', 'e', 'f'], ex, seed);
  });

  it('много исключений, но решение есть только в виде паросочетания (не круг)', () => {
    const ps = ['a', 'b', 'c', 'd', 'e', 'f'];
    const allowedPairs = new Set(['a|b', 'c|d', 'e|f']);
    const ex: Array<[string, string]> = [];
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++)
        if (!allowedPairs.has(`${ps[i]}|${ps[j]}`)) ex.push([ps[i], ps[j]]);
    const r = expectValid(ps, ex);
    if (r.ok) expect(r.mode).toBe('matching');
  });

  it('большая группа 60 человек со случайными исключениями', () => {
    const ps = people(60);
    const rng = seededRng(42);
    const ex: Array<[string, string]> = [];
    for (let i = 0; i < 150; i++) {
      const a = ps[Math.floor(rng() * ps.length)];
      const b = ps[Math.floor(rng() * ps.length)];
      if (a !== b) ex.push([a, b]);
    }
    const t = Date.now();
    expectValid(ps, ex);
    expect(Date.now() - t).toBeLessThan(2000);
  });

  it('корпоративный режим: 300 человек', () => {
    expectValid(people(300), []);
  });
});

describe('жеребьёвка: невозможные конфигурации', () => {
  it('меньше 3 участников', () => {
    const r = draw(['a', 'b'], []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('TOO_FEW_PARTICIPANTS');
  });

  it('3 человека и одна пара-исключение — невозможно, причина: a и b могут дарить только c', () => {
    const r = draw(['a', 'b', 'c'], [['a', 'b']]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.code).toBe('IMPOSSIBLE');
    expect(r.availableReceivers.length).toBeLessThan(r.blockedGivers.length);
    expect(r.blockedGivers).toEqual(['a', 'b']);
    expect(r.availableReceivers).toEqual(['c']);
  });

  it('участник исключён со всеми', () => {
    const r = draw(['a', 'b', 'c', 'd'], [['a', 'b'], ['a', 'c'], ['a', 'd']]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blockedGivers).toContain('a');
    expect(r.availableReceivers.length).toBeLessThan(r.blockedGivers.length);
  });

  it('семья из 4 в группе из 6 — невозможно (4 дарителя на 2 получателя)', () => {
    const fam = ['a', 'b', 'c', 'd'];
    const ex: Array<[string, string]> = [];
    for (let i = 0; i < fam.length; i++) for (let j = i + 1; j < fam.length; j++) ex.push([fam[i], fam[j]]);
    const r = draw([...fam, 'e', 'f'], ex);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.blockedGivers.every((g) => fam.includes(g))).toBe(true);
    expect(r.availableReceivers).toEqual(['e', 'f']);
    expect(r.blockedGivers.length).toBeGreaterThan(r.availableReceivers.length);
  });
});

describe('жеребьёвка: случайность', () => {
  it('по умолчанию — криптостойкий ГПСЧ в [0, 1)', () => {
    for (let i = 0; i < 1000; i++) {
      const x = cryptoRng();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('распределение получателей равномерное: у каждого ~одинаковые шансы дарить любому', () => {
    const counts: Record<string, number> = { b: 0, c: 0, d: 0 };
    for (let i = 0; i < 6000; i++) {
      const r = draw(['a', 'b', 'c', 'd'], []);
      if (r.ok) counts[r.pairs.get('a')!]++;
    }
    for (const v of Object.values(counts)) expect(Math.abs(v / 6000 - 1 / 3)).toBeLessThan(0.04);
  });
});
