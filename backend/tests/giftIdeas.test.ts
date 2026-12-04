import { afterEach, describe, expect, it, vi } from 'vitest';

process.env.DATABASE_URL ??= 'postgres://x@localhost/x';
process.env.JWT_SECRET ??= 'test-secret-test-secret';

const { buildPrompt, fallbackIdeas, parseIdeas, suggestGifts } = await import('../src/services/ai/giftIdeas.js');
const { config } = await import('../src/config.js');

const ctx = {
  budget: 10000,
  currency: 'KZT',
  locale: 'ru',
  wishlist: [{ title: 'Книга по истории', comment: 'про Казахстан' }],
  dontGift: 'носки, косметику',
  sizes: 'M',
  hint: 'любит кофе',
  chat: ['Люблю зелёный цвет'],
};

describe('parseIdeas', () => {
  it('понимает JSON в обёртке ```json и с текстом вокруг', () => {
    const raw = 'Вот идеи:\n```json\n{"ideas":[{"title":"Кофемолка","why":"любит кофе","approxPrice":9000,"searchQuery":"ручная кофемолка"}]}\n```';
    const ideas = parseIdeas(raw, 10000);
    expect(ideas).toEqual([{ title: 'Кофемолка', why: 'любит кофе', approxPrice: 9000, searchQuery: 'ручная кофемолка' }]);
  });

  it('отбрасывает идеи дороже бюджета и битые элементы', () => {
    const raw = JSON.stringify({
      ideas: [
        { title: 'Дорого', why: '', approxPrice: 50000 },
        { why: 'нет названия' },
        { title: 'Ок', approxPrice: '8000' },
        { title: 'Без цены', approxPrice: null },
      ],
    });
    const ideas = parseIdeas(raw, 10000);
    expect(ideas.map((i) => i.title)).toEqual(['Ок', 'Без цены']);
    expect(ideas[0].searchQuery).toBe('Ок');
  });

  it('падает, если JSON нет', () => {
    expect(() => parseIdeas('не могу помочь', 10000)).toThrow();
  });
});

describe('buildPrompt', () => {
  it('содержит бюджет, вишлист, запреты, подсказку и чат — и не содержит лишнего', () => {
    const p = buildPrompt(ctx);
    for (const s of ['10000 KZT', 'Книга по истории', 'носки', 'любит кофе', 'зелёный', 'русском']) {
      expect(p).toContain(s);
    }
  });
});

describe('fallbackIdeas', () => {
  it('начинает с вишлиста и учитывает «не дарить»', () => {
    const ideas = fallbackIdeas({ ...ctx, dontGift: 'термокружка' });
    expect(ideas[0].title).toBe('Книга по истории');
    expect(ideas.some((i) => i.title.toLowerCase().includes('термокружка'))).toBe(false);
    expect(ideas.length).toBeGreaterThanOrEqual(3);
  });

  it('выбирает категорию по бюджету и языку', () => {
    const cheap = fallbackIdeas({ ...ctx, wishlist: [], budget: 3000, locale: 'en' });
    expect(cheap.map((i) => i.title)).toContain('Tea or coffee sampler');
    const rich = fallbackIdeas({ ...ctx, wishlist: [], budget: 100, currency: 'USD', locale: 'kk' });
    expect(rich.map((i) => i.title)).toContain('Сымсыз құлаққап');
  });
});

describe('suggestGifts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    config.AI_API_KEY = '';
  });

  it('без ключа — фолбэк, сеть не трогает', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await suggestGifts(ctx);
    expect(r.source).toBe('fallback');
    expect(f).not.toHaveBeenCalled();
  });

  it('Anthropic: правильный запрос и разбор ответа', async () => {
    config.AI_API_KEY = 'sk-test';
    config.AI_PROVIDER = 'anthropic';
    const f = vi.fn(async () =>
      new Response(JSON.stringify({ content: [{ type: 'text', text: '{"ideas":[{"title":"Турка","why":"для кофе","approxPrice":6000}]}' }] })),
    );
    vi.stubGlobal('fetch', f);
    const r = await suggestGifts(ctx);
    expect(r).toEqual({ source: 'ai', ideas: [{ title: 'Турка', why: 'для кофе', approxPrice: 6000, searchQuery: 'Турка' }] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('sk-test');
  });

  it('OpenAI-совместимый провайдер', async () => {
    config.AI_API_KEY = 'k';
    config.AI_PROVIDER = 'openai';
    config.AI_BASE_URL = 'https://openrouter.ai/api/v1/';
    const f = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"ideas":[{"title":"Плед"}]}' } }] })),
    );
    vi.stubGlobal('fetch', f);
    const r = await suggestGifts(ctx);
    expect(r.source).toBe('ai');
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('https://openrouter.ai/api/v1/chat/completions');
    config.AI_BASE_URL = '';
  });

  it('ошибка ИИ — тихий фолбэк', async () => {
    config.AI_API_KEY = 'k';
    config.AI_PROVIDER = 'anthropic';
    vi.stubGlobal('fetch', vi.fn(async () => new Response('overloaded', { status: 529 })));
    const log = vi.fn();
    const r = await suggestGifts(ctx, log);
    expect(r.source).toBe('fallback');
    expect(log).toHaveBeenCalled();
  });
});
