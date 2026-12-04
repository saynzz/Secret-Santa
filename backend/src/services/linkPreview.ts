import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface LinkPreview {
  url: string;
  title: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  siteName: string | null;
}

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 7000;
const MAX_REDIRECTS = 3;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export class PreviewError extends Error {}

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === '::' || v6 === '::1') return true;
  if (v6.startsWith('::ffff:')) return isPrivateIp(v6.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PreviewError('Некорректная ссылка');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new PreviewError('Нужна ссылка http(s)');
  if (url.port && url.port !== '80' && url.port !== '443') throw new PreviewError('Нестандартный порт');
  if (url.username || url.password) throw new PreviewError('Ссылка с логином не поддерживается');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new PreviewError('Адрес недоступен');
  }
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new PreviewError('Сайт не найден');
  if (addrs.some((a) => isPrivateIp(a.address))) throw new PreviewError('Адрес недоступен');
  return url;
}

async function safeFetchRaw(
  raw: string,
  accept: string,
  maxBytes = MAX_BYTES,
): Promise<{ url: URL; buf: Buffer; contentType: string; truncated: boolean }> {
  let url = await assertPublicUrl(raw);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept, 'accept-language': 'ru-RU,ru;q=0.9,kk;q=0.8,en;q=0.7' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = await assertPublicUrl(new URL(res.headers.get('location')!, url).toString());
      continue;
    }
    if (!res.ok) throw new PreviewError(`Сайт ответил ${res.status}`);
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    let truncated = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        truncated = true;
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    return { url, buf: Buffer.concat(chunks), contentType: res.headers.get('content-type') ?? '', truncated };
  }
  throw new PreviewError('Слишком много перенаправлений');
}

async function safeFetch(raw: string, accept: string) {
  const r = await safeFetchRaw(raw, accept);
  return { url: r.url, body: r.buf.toString('utf8'), contentType: r.contentType };
}

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)\b/i;

export async function fetchImageAsDataUrl(raw: string, maxKb = 400): Promise<string | null> {
  const r = await safeFetchRaw(raw, 'image/webp,image/jpeg,image/png,image/*;q=0.8', maxKb * 1024);
  const type = r.contentType.match(IMAGE_TYPES)?.[0]?.toLowerCase();
  if (!type || r.truncated || r.buf.length === 0) return null;
  return `data:${type};base64,${r.buf.toString('base64')}`;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

const clean = (s: string | null | undefined, max = 200) => {
  if (!s) return null;
  const v = decodeEntities(String(s)).replace(/\s+/g, ' ').trim();
  return v ? v.slice(0, max) : null;
};

export function parsePrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const m = v.replace(/\s|\u00a0/g, '').match(/\d+(?:[.,]\d{1,2})?/);
  if (!m) return null;
  const n = Number(m[0].replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n) : null;
}

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(`<(?:meta|span|div|data|link)\\b[^>]*(?:property|name|itemprop)\\s*=\\s*["']${key.replace(/[:.]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  if (!tag) return null;
  return tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/content\s*=\s*'([^']*)'/i)?.[1] ?? null;
}

function itempropText(html: string, key: string): string | null {
  const m = html.match(new RegExp(`<(span|div|p|b|strong)\\b[^>]*itemprop\\s*=\\s*["']${key}["'][^>]*>([^<]{1,80})</\\1>`, 'i'));
  return m?.[2] ?? null;
}

export function jsonAfter(html: string, marker: string): Json | null {
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const start = html.indexOf('{', at + marker.length);
  if (start < 0 || start - at - marker.length > 20) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < html.length && i - start < 2_000_000; i++) {
    const c = html[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(html.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const SITES: [RegExp, string, string | null][] = [
  [/(^|\.)kaspi\.kz$/, 'Kaspi.kz', 'KZT'],
  [/(^|\.)wildberries\.kz$/, 'Wildberries', 'KZT'],
  [/(^|\.)(wildberries\.ru|wb\.ru)$/, 'Wildberries', 'RUB'],
  [/(^|\.)ozon\.kz$/, 'Ozon', 'KZT'],
  [/(^|\.)ozon\.ru$/, 'Ozon', 'RUB'],
  [/(^|\.)lamoda\.kz$/, 'Lamoda', 'KZT'],
  [/(^|\.)lamoda\.ru$/, 'Lamoda', 'RUB'],
  [/(^|\.)technodom\.kz$/, 'Technodom', 'KZT'],
  [/(^|\.)sulpak\.kz$/, 'Sulpak', 'KZT'],
  [/(^|\.)mechta\.kz$/, 'Mechta', 'KZT'],
  [/(^|\.)alser\.kz$/, 'Alser', 'KZT'],
  [/(^|\.)flip\.kz$/, 'Flip.kz', 'KZT'],
  [/(^|\.)(meloman|marwin)\.kz$/, 'Meloman', 'KZT'],
  [/(^|\.)halykmarket\.kz$/, 'Halyk Market', 'KZT'],
  [/(^|\.)(market\.yandex\.ru|ya\.ru)$/, 'Яндекс Маркет', 'RUB'],
  [/(^|\.)aliexpress\.(ru|com)$/, 'AliExpress', null],
];

export function siteInfo(host: string): { name: string; currency: string | null } {
  const h = host.replace(/^www\./, '').toLowerCase();
  const hit = SITES.find(([re]) => re.test(h));
  if (hit) return { name: hit[1], currency: hit[2] };
  return { name: h, currency: h.endsWith('.kz') ? 'KZT' : h.endsWith('.ru') ? 'RUB' : null };
}

function fromKaspi(html: string): Partial<Omit<LinkPreview, 'url'>> {
  const item = jsonAfter(html, 'BACKEND.components.item');
  if (!item) return {};
  const card = item.card ?? item;
  const gallery = item.galleryImages ?? card.galleryImages ?? card.images ?? [];
  const img = Array.isArray(gallery) ? gallery[0] : null;
  return {
    title: clean(card.title ?? card.name),
    price: parsePrice(card.price ?? card.unitPrice ?? item.price ?? card.promoPrice),
    imageUrl: typeof img === 'string' ? img : (img?.large ?? img?.medium ?? img?.url ?? null),
    currency: 'KZT',
  };
}

type Json = any;

function findProduct(node: Json): Json | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const p = findProduct(n);
      if (p) return p;
    }
    return null;
  }
  const type = node['@type'];
  if (type === 'Product' || (Array.isArray(type) && type.includes('Product'))) return node;
  if (node['@graph']) return findProduct(node['@graph']);
  return null;
}

export function parseHtml(html: string, pageUrl: string): Omit<LinkPreview, 'url'> {
  const out: Omit<LinkPreview, 'url'> = { title: null, imageUrl: null, price: null, currency: null, siteName: null };
  const host = new URL(pageUrl).hostname;
  const site = siteInfo(host);

  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const product = findProduct(JSON.parse(m[1].trim()));
      if (!product) continue;
      out.title = clean(product.name);
      const img = Array.isArray(product.image) ? product.image[0] : product.image;
      out.imageUrl = typeof img === 'string' ? img : (img?.url ?? null);
      const offers = Array.isArray(product.offers) ? product.offers[0] : product.offers;
      if (offers) {
        out.price = parsePrice(offers.price ?? offers.lowPrice);
        out.currency = clean(offers.priceCurrency, 3);
      }
      break;
    } catch {
    }
  }

  if (/(^|\.)kaspi\.kz$/.test(host)) {
    const k = fromKaspi(html);
    out.title ??= k.title ?? null;
    out.price ??= k.price ?? null;
    out.imageUrl ??= k.imageUrl ?? null;
  }

  out.title ??= clean(metaContent(html, 'og:title')) ?? clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  out.imageUrl ??= metaContent(html, 'og:image') ?? metaContent(html, 'og:image:url') ?? metaContent(html, 'image');
  out.price ??= parsePrice(
    metaContent(html, 'product:price:amount') ??
      metaContent(html, 'og:price:amount') ??
      metaContent(html, 'price') ??
      itempropText(html, 'price'),
  );
  out.currency ??= clean(metaContent(html, 'product:price:currency') ?? metaContent(html, 'og:price:currency') ?? metaContent(html, 'priceCurrency'), 3);
  if (out.price != null) out.currency ??= site.currency;
  out.siteName = clean(metaContent(html, 'og:site_name'), 60) ?? site.name;

  if (out.imageUrl) {
    try {
      const abs = new URL(decodeEntities(out.imageUrl), pageUrl);
      out.imageUrl = abs.protocol === 'https:' || abs.protocol === 'http:' ? abs.toString().slice(0, 1000) : null;
    } catch {
      out.imageUrl = null;
    }
  }
  if (out.currency) out.currency = out.currency.toUpperCase();
  if (out.currency === 'RUR') out.currency = 'RUB';
  if (out.currency === '₸' || out.currency === 'ТГ') out.currency = 'KZT';
  return out;
}

export function wildberriesId(url: URL): string | null {
  if (!/(^|\.)wildberries\.(ru|kz|by|am|kg|uz)$/.test(url.hostname) && !/(^|\.)wb\.ru$/.test(url.hostname)) return null;
  return url.pathname.match(/\/catalog\/(\d{5,12})\//)?.[1] ?? null;
}

const WB_BASKETS: [number, number][] = [
  [143, 1], [287, 2], [431, 3], [719, 4], [1007, 5], [1061, 6], [1115, 7], [1169, 8], [1313, 9], [1601, 10],
  [1655, 11], [1919, 12], [2045, 13], [2189, 14], [2405, 15], [2621, 16], [2837, 17], [3053, 18], [3269, 19],
  [3485, 20], [3701, 21], [3917, 22], [4133, 23], [4349, 24], [4565, 25], [4877, 26], [5189, 27], [5501, 28],
  [5813, 29], [6125, 30], [6437, 31], [6749, 32], [7061, 33], [7373, 34], [7685, 35], [7997, 36], [8309, 37],
];

export function wildberriesImageUrls(id: string): string[] {
  const n = Number(id);
  const vol = Math.floor(n / 100000);
  const part = Math.floor(n / 1000);
  const found = WB_BASKETS.find(([max]) => vol <= max)?.[1] ?? WB_BASKETS.length + 1;
  return [found, found + 1, found - 1]
    .filter((b) => b >= 1)
    .map((b) => `https://basket-${String(b).padStart(2, '0')}.wbbasket.ru/vol${vol}/part${part}/${n}/images/big/1.webp`);
}

async function fromWildberries(id: string, host: string): Promise<Omit<LinkPreview, 'url'> | null> {
  const kz = host.endsWith('.kz');
  const query = `appType=1&curr=${kz ? 'kzt' : 'rub'}&dest=-1257786&spp=30&nm=${id}`;
  let p: Json = null;
  for (const v of ['v4', 'v2']) {
    try {
      const { body } = await safeFetch(`https://card.wb.ru/cards/${v}/detail?${query}`, 'application/json');
      const j = JSON.parse(body);
      p = j?.products?.[0] ?? j?.data?.products?.[0] ?? null;
      if (p) break;
    } catch {
    }
  }
  if (!p) return null;
  const kopecks = p.sizes?.find((s: Json) => s?.price?.product)?.price?.product ?? p.salePriceU ?? null;
  let imageUrl: string | null = null;
  for (const u of wildberriesImageUrls(id)) {
    imageUrl = await fetchImageAsDataUrl(u).catch(() => null);
    if (imageUrl) break;
  }
  return {
    title: clean([p.brand, p.name].filter(Boolean).join(' ')),
    imageUrl,
    price: kopecks ? Math.round(kopecks / 100) : null,
    currency: kz ? 'KZT' : 'RUB',
    siteName: 'Wildberries',
  };
}

export function ozonPath(url: URL): string | null {
  if (!/(^|\.)ozon\.(ru|kz)$/.test(url.hostname)) return null;
  return /^\/product\//.test(url.pathname) ? url.pathname : null;
}

export function parseOzonWidgets(json: Json, host: string): Omit<LinkPreview, 'url'> | null {
  const states: Record<string, string> = json?.widgetStates ?? {};
  const pick = (prefix: string): Json => {
    const key = Object.keys(states).find((k) => k.startsWith(prefix));
    if (!key) return null;
    try {
      return JSON.parse(states[key]);
    } catch {
      return null;
    }
  };
  const heading = pick('webProductHeading');
  const price = pick('webPrice');
  const gallery = pick('webGallery');
  const title = clean(heading?.title);
  if (!title) return null;
  return {
    title,
    price: parsePrice(price?.cardPrice ?? price?.price ?? price?.originalPrice),
    imageUrl: gallery?.coverImage ?? gallery?.images?.[0]?.src ?? null,
    currency: siteInfo(host).currency,
    siteName: 'Ozon',
  };
}

async function fromOzon(url: URL, path: string): Promise<Omit<LinkPreview, 'url'> | null> {
  const api = `https://${url.hostname}/api/entrypoint-api.bx/page/json/v2?url=${encodeURIComponent(path)}`;
  const { body } = await safeFetch(api, 'application/json');
  const data = parseOzonWidgets(JSON.parse(body), url.hostname);
  if (data?.imageUrl) data.imageUrl = await fetchImageAsDataUrl(data.imageUrl).catch(() => null);
  return data;
}

export async function linkPreview(raw: string): Promise<LinkPreview> {
  const url = await assertPublicUrl(raw.trim());
  const wbId = wildberriesId(url);
  if (wbId) {
    const wb = await fromWildberries(wbId, url.hostname).catch(() => null);
    if (wb?.title) return { url: url.toString(), ...wb };
  }
  let data: Omit<LinkPreview, 'url'> | null = null;
  let failure: unknown = null;
  try {
    const page = await safeFetch(url.toString(), 'text/html,application/xhtml+xml');
    if (!/html|xml/i.test(page.contentType) && !page.body.trimStart().startsWith('<')) {
      throw new PreviewError('По ссылке не страница');
    }
    data = parseHtml(page.body, page.url.toString());
  } catch (e) {
    failure = e;
  }
  const oz = ozonPath(url);
  if (oz && (!data?.title || data.price == null)) {
    const o = await fromOzon(url, oz).catch(() => null);
    if (o?.title) return { url: url.toString(), ...o };
  }
  if (!data) throw failure instanceof Error ? failure : new PreviewError('сайт не ответил');
  if (!data.title) throw new PreviewError('Не нашли название товара');
  data.imageUrl = data.imageUrl ? await fetchImageAsDataUrl(data.imageUrl).catch(() => null) : null;
  return { url: url.toString(), ...data };
}
