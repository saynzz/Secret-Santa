import { describe, expect, it } from 'vitest';

process.env.DATABASE_URL ??= 'postgres://x@localhost/x';
process.env.JWT_SECRET ??= 'test-secret-test-secret';

const { decryptJson, encryptJson } = await import('../src/services/delivery/crypto.js');
const { newTrackingCode } = await import('../src/services/delivery/provider.js');

const addr = { fullName: 'Айгерим Н.', phone: '+7 701 123 45 67', address: 'Алматы, ул. Абая 1, кв. 5' };

describe('шифрование адресов доставки', () => {
  it('туда и обратно', () => {
    expect(decryptJson(encryptJson(addr))).toEqual(addr);
  });

  it('в шифротексте нет ни адреса, ни телефона', () => {
    const blob = encryptJson(addr);
    expect(blob).not.toContain('Абая');
    expect(blob).not.toContain('701');
    expect(blob.startsWith('v1.')).toBe(true);
  });

  it('одинаковый адрес шифруется каждый раз по-разному (случайный IV)', () => {
    expect(encryptJson(addr)).not.toBe(encryptJson(addr));
  });

  it('подмена шифротекста обнаруживается', () => {
    const [v, iv, tag, data] = encryptJson(addr).split('.');
    const forged = [v, iv, tag, data.slice(0, -2) + (data.endsWith('A') ? 'BB' : 'AA')].join('.');
    expect(() => decryptJson(forged)).toThrow();
  });

  it('чужой ключ не расшифрует', () => {
    const blob = encryptJson(addr);
    expect(() => decryptJson(blob, Buffer.alloc(32, 7))).toThrow();
  });
});

describe('трек-номер', () => {
  it('формат SANTA-XXXX-XXXX и уникальность', () => {
    const codes = new Set(Array.from({ length: 2000 }, newTrackingCode));
    expect(codes.size).toBe(2000);
    for (const c of [...codes].slice(0, 20)) expect(c).toMatch(/^SANTA-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
