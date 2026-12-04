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
  const re = new RegExp(`<meta\\b[^>]*(?:property|name|itemprop)\\s*=\\s*["']${key.replace(/[:.]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  if (!tag) return null;
  return tag.match(/content\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/content\s*=\s*'([^']*)'/i)?.[1] ?? null;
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

  out.title ??= clean(metaContent(html, 'og:title')) ?? clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  out.imageUrl ??= metaContent(html, 'og:image') ?? metaContent(html, 'og:image:url');
  out.price ??= parsePrice(metaContent(html, 'product:price:amount') ?? metaContent(html, 'og:price:amount') ?? metaContent(html, 'price'));
  out.currency ??= clean(metaContent(html, 'product:price:currency') ?? metaContent(html, 'og:price:currency') ?? metaContent(html, 'priceCurrency'), 3);
  out.siteName = clean(metaContent(html, 'og:site_name'), 60) ?? new URL(pageUrl).hostname.replace(/^www\./, '');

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
  return out;
}

export function wildberriesId(url: URL): string | null {
  if (!/(^|\.)wildberries\.(ru|kz|by|am|kg|uz)$/.test(url.hostname) && !/(^|\.)wb\.ru$/.test(url.hostname)) return null;
  return url.pathname.match(/\/catalog\/(\d{5,12})\//)?.[1] ?? null;
}

async function fromWildberries(id: string, host: string): Promise<Omit<LinkPreview, 'url'> | null> {
  const kz = host.endsWith('.kz');
  const api = `https://card.wb.ru/cards/v2/detail?appType=1&curr=${kz ? 'kzt' : 'rub'}&dest=-1257786&spp=30&nm=${id}`;
  const { body } = await safeFetch(api, 'application/json');
  const p = JSON.parse(body)?.data?.products?.[0];
  if (!p) return null;
  const kopecks = p.sizes?.find((s: Json) => s?.price?.product)?.price?.product ?? p.salePriceU ?? null;
  return {
    title: clean([p.brand, p.name].filter(Boolean).join(' ')),
    imageUrl: null,
    price: kopecks ? Math.round(kopecks / 100) : null,
    currency: kz ? 'KZT' : 'RUB',
    siteName: 'Wildberries',
  };
}

export async function linkPreview(raw: string): Promise<LinkPreview> {
  const url = await assertPublicUrl(raw.trim());
  const wbId = wildberriesId(url);
  if (wbId) {
    const wb = await fromWildberries(wbId, url.hostname).catch(() => null);
    if (wb?.title) return { url: url.toString(), ...wb };
  }
  const page = await safeFetch(url.toString(), 'text/html,application/xhtml+xml');
  if (!/html|xml/i.test(page.contentType) && !page.body.trimStart().startsWith('<')) {
    throw new PreviewError('По ссылке не страница');
  }
  const data = parseHtml(page.body, page.url.toString());
  if (!data.title) throw new PreviewError('Не нашли название товара');
  data.imageUrl = data.imageUrl ? await fetchImageAsDataUrl(data.imageUrl).catch(() => null) : null;
  return { url: url.toString(), ...data };
}
