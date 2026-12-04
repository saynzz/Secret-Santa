import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(async (host: string) =>
    host === 'evil-rebind.test' ? [{ address: '10.0.0.7', family: 4 }] : [{ address: '93.184.216.34', family: 4 }],
  ),
}));
import {
  assertPublicUrl,
  decodeEntities,
  fetchImageAsDataUrl,
  isPrivateIp,
  jsonAfter,
  ozonPath,
  parseOzonWidgets,
  siteInfo,
  wildberriesImageUrls,
  linkPreview,
  parseHtml,
  parsePrice,
  wildberriesId,
} from '../src/services/linkPreview.js';

describe('SSRF-защита', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1'])(
    'приватный адрес %s',
    (ip) => expect(isPrivateIp(ip)).toBe(true),
  );
  it.each(['8.8.8.8', '95.59.1.1', '172.32.0.1', '2a00:1450::1'])('публичный адрес %s', (ip) => expect(isPrivateIp(ip)).toBe(false));

  it.each([
    'http://localhost/x',
    'http://127.0.0.1/',
    'http://[::1]/',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5/admin',
    'https://kaspi.kz:8443/',
    'ftp://example.com/',
    'file:///etc/passwd',
    'https://user:pass@example.com/',
    'не ссылка',
  ])('отклоняет %s', async (u) => {
    await expect(assertPublicUrl(u)).rejects.toThrow();
  });
});

describe('разбор страницы товара', () => {
  it('JSON-LD Product (как у Kaspi/Ozon)', () => {
    const html = `<html><head><title>Магазин</title>
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Термокружка Stanley 473 мл",
      "image":["https://cdn.example.kz/p/1.jpg"],"offers":{"@type":"Offer","price":"12990","priceCurrency":"KZT"}}</script></head></html>`;
    expect(parseHtml(html, 'https://kaspi.kz/shop/p/x')).toEqual({
      title: 'Термокружка Stanley 473 мл',
      imageUrl: 'https://cdn.example.kz/p/1.jpg',
      price: 12990,
      currency: 'KZT',
      siteName: 'Kaspi.kz',
    });
  });

  it('JSON-LD в @graph, offers — массив, AggregateOffer', () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"BreadcrumbList"},{"@type":["Product"],"name":"Книга","image":{"url":"/img/b.png"},
      "offers":[{"@type":"AggregateOffer","lowPrice":4500.5,"priceCurrency":"rub"}]}]}</script>`;
    const r = parseHtml(html, 'https://shop.example.com/book/1');
    expect(r).toMatchObject({ title: 'Книга', imageUrl: 'https://shop.example.com/img/b.png', price: 4501, currency: 'RUB' });
  });

  it('OpenGraph и сущности HTML', () => {
    const html = `<meta property="og:title" content="Плед &laquo;Уют&raquo; &amp; подушка">
      <meta content='https://img.example.com/a.jpg' property='og:image'>
      <meta property="product:price:amount" content="7 990,00"><meta property="product:price:currency" content="KZT">
      <meta property="og:site_name" content="Мой магазин">`;
    expect(parseHtml(html, 'https://example.com/')).toEqual({
      title: 'Плед «Уют» & подушка',
      imageUrl: 'https://img.example.com/a.jpg',
      price: 7990,
      currency: 'KZT',
      siteName: 'Мой магазин',
    });
  });

  it('только <title>; картинка javascript: отбрасывается', () => {
    const r = parseHtml('<title> Настольная игра </title><meta property="og:image" content="javascript:alert(1)">', 'https://x.kz/');
    expect(r.title).toBe('Настольная игра');
    expect(r.imageUrl).toBeNull();
  });

  it('битый JSON-LD не ломает разбор', () => {
    const r = parseHtml('<script type="application/ld+json">{oops</script><meta property="og:title" content="Ок">', 'https://x.kz/');
    expect(r.title).toBe('Ок');
  });

  it('цены и сущности', () => {
    expect(parsePrice('12 990 ₸')).toBe(12990);
    expect(parsePrice('1 299,50')).toBe(1300);
    expect(parsePrice(499)).toBe(499);
    expect(parsePrice('нет')).toBeNull();
    expect(decodeEntities('&#1058;&#x435;&quot;')).toBe('Те"');
  });

  it('id товара Wildberries', () => {
    expect(wildberriesId(new URL('https://www.wildberries.kz/catalog/123456789/detail.aspx'))).toBe('123456789');
    expect(wildberriesId(new URL('https://kaspi.kz/catalog/123456789/'))).toBeNull();
  });
});

describe('маркетплейсы', () => {
  it('Kaspi: название, цена и фото из BACKEND.components.item', () => {
    const html = `<html><head><title>Kaspi Магазин</title></head><body><script>
      BACKEND.components.item = {"card":{"id":"113137790","title":"Apple iPhone 15 128Gb черный","price":389990,"promoConditions":{"x":"a}b"}},
      "galleryImages":[{"large":"https://resources.cdn-kaspi.kz/img/m/p/h1.jpg?format=gallery-large","small":"s.jpg"}]};
      BACKEND.components.other = {};</script></body></html>`;
    expect(parseHtml(html, 'https://kaspi.kz/shop/p/apple-iphone-15-128gb-chernyi-113137790/')).toEqual({
      title: 'Apple iPhone 15 128Gb черный',
      imageUrl: 'https://resources.cdn-kaspi.kz/img/m/p/h1.jpg?format=gallery-large',
      price: 389990,
      currency: 'KZT',
      siteName: 'Kaspi.kz',
    });
  });

  it('Kaspi: если нет JSON, берётся OpenGraph, валюта — тенге', () => {
    const html = `<meta property="og:title" content="Плед 200x220"><meta itemprop="price" content="8990">`;
    expect(parseHtml(html, 'https://kaspi.kz/shop/p/pled-1/')).toMatchObject({ title: 'Плед 200x220', price: 8990, currency: 'KZT' });
  });

  it('microdata: цена текстом внутри itemprop', () => {
    const html = `<title>Наушники</title><span class="p" itemprop="price">12 990 ₸</span>`;
    expect(parseHtml(html, 'https://shop.kz/x')).toMatchObject({ price: 12990, currency: 'KZT' });
  });

  it('jsonAfter: фигурные скобки внутри строк не ломают разбор', () => {
    expect(jsonAfter('x = {"a":"}{","b":{"c":1}}; y', 'x =')).toEqual({ a: '}{', b: { c: 1 } });
    expect(jsonAfter('нет маркера', 'x =')).toBeNull();
  });

  it('названия магазинов и валюта по домену', () => {
    expect(siteInfo('www.ozon.kz')).toEqual({ name: 'Ozon', currency: 'KZT' });
    expect(siteInfo('wildberries.ru')).toEqual({ name: 'Wildberries', currency: 'RUB' });
    expect(siteInfo('shop.example.com')).toEqual({ name: 'shop.example.com', currency: null });
  });

  it('Ozon: путь товара и разбор виджетов', () => {
    expect(ozonPath(new URL('https://www.ozon.kz/product/pled-123456/?asb=1'))).toBe('/product/pled-123456/');
    expect(ozonPath(new URL('https://www.ozon.kz/category/x/'))).toBeNull();
    const json = {
      widgetStates: {
        'webProductHeading-3385933-default-1': JSON.stringify({ title: 'Плед флисовый' }),
        'webPrice-3121879-default-1': JSON.stringify({ cardPrice: '7 490 ₸', price: '7 990 ₸' }),
        'webGallery-3311629-default-1': JSON.stringify({ coverImage: 'https://ir.ozone.ru/s3/x.jpg' }),
      },
    };
    expect(parseOzonWidgets(json, 'www.ozon.kz')).toEqual({
      title: 'Плед флисовый',
      price: 7490,
      imageUrl: 'https://ir.ozone.ru/s3/x.jpg',
      currency: 'KZT',
      siteName: 'Ozon',
    });
  });

  it('Wildberries: адрес фото по номеру товара', () => {
    expect(wildberriesImageUrls('12345678')[0]).toBe('https://basket-01.wbbasket.ru/vol123/part12345/12345678/images/big/1.webp');
  });
});

describe('linkPreview целиком (сеть подменена)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Wildberries: название и цена из JSON карточки', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ data: { products: [{ brand: 'Bork', name: 'Чайник', sizes: [{ price: { product: 2599000 } }] }] } }), {
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    const f = vi.mocked(fetch);
    const r = await linkPreview('https://www.wildberries.kz/catalog/123456/detail.aspx');
    expect(r).toMatchObject({ title: 'Bork Чайник', price: 25990, currency: 'KZT', siteName: 'Wildberries' });
    expect(String(f.mock.calls[0][0])).toContain('card.wb.ru/cards/v4/detail?appType=1&curr=kzt');
  });

  it('Ozon: страница закрыта антиботом — данные берутся из API страницы', async () => {
    const widgets = {
      widgetStates: {
        'webProductHeading-1': JSON.stringify({ title: 'Термокружка' }),
        'webPrice-1': JSON.stringify({ price: '5 990 ₸' }),
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: URL | string) =>
        String(u).includes('/api/entrypoint-api.bx/')
          ? new Response(JSON.stringify(widgets), { headers: { 'content-type': 'application/json' } })
          : new Response('blocked', { status: 403 }),
      ),
    );
    const r = await linkPreview('https://www.ozon.kz/product/termokruzhka-42/');
    expect(r).toMatchObject({ title: 'Термокружка', price: 5990, currency: 'KZT', siteName: 'Ozon' });
  });

  it('редирект на внутренний адрес блокируется', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } })),
    );
    await expect(linkPreview('http://93.184.216.34/item')).rejects.toThrow('Адрес недоступен');
  });

  it('домен, который резолвится во внутреннюю сеть, блокируется', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await expect(linkPreview('https://evil-rebind.test/item')).rejects.toThrow('Адрес недоступен');
    expect(f).not.toHaveBeenCalled();
  });

  it('HTML-страница: картинка скачивается сервером и отдаётся как data URL', async () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: URL | string) =>
        String(u).endsWith('/c.png')
          ? new Response(png, { headers: { 'content-type': 'image/png' } })
          : new Response('<meta property="og:title" content="Свеча"><meta property="og:image" content="/c.png">', {
              headers: { 'content-type': 'text/html; charset=utf-8' },
            }),
      ),
    );
    const r = await linkPreview('http://93.184.216.34/item');
    expect(r.title).toBe('Свеча');
    expect(r.imageUrl).toBe(`data:image/png;base64,${png.toString('base64')}`);
  });

  it('«картинка», которая на деле HTML, не сохраняется', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>трекер</html>', { headers: { 'content-type': 'text/html' } })));
    expect(await fetchImageAsDataUrl('http://93.184.216.34/pixel.gif')).toBeNull();
  });
});
