import { z } from 'zod';
import { config } from '../../config.js';

export interface GiftContext {
  budget: number;
  currency: string;
  locale: string;
  wishlist: { title: string; comment: string | null }[];
  dontGift: string | null;
  sizes: string | null;
  hint: string | null;
  chat: string[];
}

export interface GiftIdea {
  title: string;
  why: string;
  approxPrice: number | null;
  searchQuery: string;
}

export interface GiftIdeasResult {
  ideas: GiftIdea[];
  source: 'ai' | 'fallback';
}

const ideaSchema = z.object({
  title: z.string().min(1).max(120),
  why: z.string().max(400).default(''),
  approxPrice: z.coerce.number().int().nonnegative().nullable().optional().catch(null),
  searchQuery: z.string().max(120).optional(),
});
const responseSchema = z.object({ ideas: z.array(z.unknown()).min(1) });

const LANG = { ru: 'русском', kk: 'казахском', en: 'английском' } as const;

export function buildPrompt(ctx: GiftContext): string {
  const lang = LANG[ctx.locale as keyof typeof LANG] ?? LANG.ru;
  const lines = [
    `Ты помогаешь участнику «Тайного Санты» выбрать подарок. Предложи 5 конкретных идей.`,
    `Бюджет: до ${ctx.budget} ${ctx.currency}. Не превышай его. Страна покупателя — Казахстан, товары должны продаваться на Kaspi, Wildberries или Ozon.`,
  ];
  if (ctx.wishlist.length) {
    lines.push(
      `Вишлист получателя:\n` +
        ctx.wishlist.map((w) => `- ${w.title}${w.comment ? ` (${w.comment})` : ''}`).join('\n'),
    );
  } else {
    lines.push('Вишлист получателя пуст.');
  }
  if (ctx.dontGift) lines.push(`Получатель просил НЕ дарить: ${ctx.dontGift}. Строго исключи это.`);
  if (ctx.sizes) lines.push(`Размеры получателя: ${ctx.sizes}.`);
  if (ctx.hint) lines.push(`Что даритель знает о получателе: ${ctx.hint}`);
  if (ctx.chat.length) lines.push(`Что получатель писал в анонимном чате:\n${ctx.chat.map((m) => `- ${m}`).join('\n')}`);
  lines.push(
    `Идеи должны опираться на вишлист и интересы, но не повторять позиции вишлиста дословно — предложи варианты и дополнения.`,
    `Ответь на ${lang} языке СТРОГО одним JSON-объектом без пояснений и без markdown:`,
    `{"ideas":[{"title":"короткое название","why":"почему подойдёт, 1 предложение","approxPrice":число в ${ctx.currency} или null,"searchQuery":"запрос для поиска в магазине"}]}`,
  );
  return lines.join('\n\n');
}

export function parseIdeas(raw: string, budget: number): GiftIdea[] {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no JSON in AI response');
  const parsed = responseSchema.parse(JSON.parse(raw.slice(start, end + 1)));
  const ideas: GiftIdea[] = [];
  for (const item of parsed.ideas) {
    const r = ideaSchema.safeParse(item);
    if (!r.success) continue;
    const price = r.data.approxPrice ?? null;
    ideas.push({
      title: r.data.title.trim(),
      why: r.data.why.trim(),
      approxPrice: price,
      searchQuery: (r.data.searchQuery || r.data.title).trim(),
    });
  }
  const fit = ideas.filter((i) => i.approxPrice === null || i.approxPrice <= budget * 1.1);
  if (!fit.length) throw new Error('AI returned no valid ideas');
  return fit.slice(0, 6);
}

async function callAnthropic(prompt: string): Promise<string> {
  const res = await fetch(`${config.AI_BASE_URL || 'https://api.anthropic.com'}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.AI_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.AI_MODEL || 'claude-haiku-5-5',
      max_tokens: 1200,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  return data.content.map((c) => c.text ?? '').join('');
}

async function callOpenAICompatible(prompt: string): Promise<string> {
  const base = (config.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.AI_API_KEY}` },
    body: JSON.stringify({
      model: config.AI_MODEL || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`AI ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content ?? '';
}

export const aiEnabled = () => Boolean(config.AI_API_KEY);

export async function suggestGifts(
  ctx: GiftContext,
  log: (msg: string) => void = console.error,
): Promise<GiftIdeasResult> {
  if (aiEnabled()) {
    try {
      const prompt = buildPrompt(ctx);
      const raw = config.AI_PROVIDER === 'openai' ? await callOpenAICompatible(prompt) : await callAnthropic(prompt);
      return { ideas: parseIdeas(raw, ctx.budget), source: 'ai' };
    } catch (e) {
      log(`gift ideas: AI failed, using fallback — ${(e as Error).message}`);
    }
  }
  return { ideas: fallbackIdeas(ctx), source: 'fallback' };
}

const TO_KZT: Record<string, number> = { KZT: 1, RUB: 5.5, USD: 500, EUR: 540 };

type L = { ru: string; kk: string; en: string };
const pick = (l: L, locale: string) => l[locale as keyof L] ?? l.ru;

const TIERS: { maxKzt: number; ideas: { title: L; why: L }[] }[] = [
  {
    maxKzt: 5000,
    ideas: [
      { title: { ru: 'Набор чая или кофе', kk: 'Шай немесе кофе жиынтығы', en: 'Tea or coffee sampler' }, why: { ru: 'Беспроигрышный тёплый подарок на зиму', kk: 'Қысқа арналған жылы сыйлық', en: 'A safe, cosy winter gift' } },
      { title: { ru: 'Новогодняя свеча', kk: 'Жаңа жылдық шам', en: 'Festive scented candle' }, why: { ru: 'Создаёт праздничное настроение', kk: 'Мерекелік көңіл-күй сыйлайды', en: 'Sets a festive mood' } },
      { title: { ru: 'Шоколад ручной работы', kk: 'Қолдан жасалған шоколад', en: 'Handmade chocolate' }, why: { ru: 'Сладкое любят почти все', kk: 'Тәттіні бәрі жақсы көреді', en: 'Almost everyone loves sweets' } },
      { title: { ru: 'Тёплые варежки', kk: 'Жылы қолғап', en: 'Warm mittens' }, why: { ru: 'Пригодятся в морозы', kk: 'Аязда керек болады', en: 'Handy in frosty weather' } },
    ],
  },
  {
    maxKzt: 15000,
    ideas: [
      { title: { ru: 'Термокружка', kk: 'Термокружка', en: 'Travel thermo mug' }, why: { ru: 'Практично для дороги и офиса', kk: 'Жолға және кеңсеге ыңғайлы', en: 'Practical for commute and office' } },
      { title: { ru: 'Настольная игра', kk: 'Үстел ойыны', en: 'Board game' }, why: { ru: 'Повод собраться с друзьями', kk: 'Достармен жиналуға себеп', en: 'A reason to gather with friends' } },
      { title: { ru: 'Плед', kk: 'Жұмсақ жамылғы', en: 'Cosy blanket' }, why: { ru: 'Уютный подарок на зимние вечера', kk: 'Қысқы кештерге жайлы сыйлық', en: 'Perfect for winter evenings' } },
      { title: { ru: 'Беспроводная зарядка', kk: 'Сымсыз зарядтағыш', en: 'Wireless charger' }, why: { ru: 'Полезна каждый день', kk: 'Күнде пайдалы', en: 'Useful every day' } },
    ],
  },
  {
    maxKzt: Infinity,
    ideas: [
      { title: { ru: 'Беспроводные наушники', kk: 'Сымсыз құлаққап', en: 'Wireless earbuds' }, why: { ru: 'Пригодятся в дороге и спорте', kk: 'Жолда және спортта керек', en: 'Great for commute and sport' } },
      { title: { ru: 'Сертификат на впечатление', kk: 'Әсер сертификаты', en: 'Experience gift card' }, why: { ru: 'Получатель выберет сам: мастер-класс, спа, квест', kk: 'Алушы өзі таңдайды: шеберлік сабағы, спа, квест', en: 'They pick: workshop, spa or escape room' } },
      { title: { ru: 'Умная колонка', kk: 'Ақылды колонка', en: 'Smart speaker' }, why: { ru: 'Музыка и помощник в одном', kk: 'Музыка мен көмекші бірге', en: 'Music and assistant in one' } },
      { title: { ru: 'Качественный рюкзак', kk: 'Сапалы рюкзак', en: 'Quality backpack' }, why: { ru: 'Вещь, которой пользуются годами', kk: 'Жылдар бойы қолданылатын зат', en: 'Something used for years' } },
    ],
  },
];

export function fallbackIdeas(ctx: GiftContext): GiftIdea[] {
  const banned = (ctx.dontGift ?? '')
    .toLowerCase()
    .split(/[,;.\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  const isBanned = (title: string) => banned.some((b) => title.toLowerCase().includes(b));

  const fromWishlist: GiftIdea[] = ctx.wishlist.slice(0, 2).map((w) => ({
    title: w.title,
    why: pick({ ru: 'Есть в вишлисте получателя', kk: 'Алушының тілектер тізімінде бар', en: 'It’s on their wishlist' }, ctx.locale),
    approxPrice: null,
    searchQuery: w.title,
  }));

  const budgetKzt = ctx.budget * (TO_KZT[ctx.currency] ?? 1);
  const tier = TIERS.find((t) => budgetKzt <= t.maxKzt)!;
  const generic: GiftIdea[] = tier.ideas.map((i) => {
    const title = pick(i.title, ctx.locale);
    return { title, why: pick(i.why, ctx.locale), approxPrice: null, searchQuery: title };
  });

  return [...fromWishlist, ...generic].filter((i) => !isBanned(i.title)).slice(0, 5);
}
