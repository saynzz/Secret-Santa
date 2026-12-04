import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { config } from '../../config.js';

let cachedKey: Buffer | null = null;

export function deliveryKey(): Buffer {
  if (cachedKey) return cachedKey;
  if (/^[0-9a-f]{64}$/i.test(config.DELIVERY_KEY)) {
    cachedKey = Buffer.from(config.DELIVERY_KEY, 'hex');
  } else {
    cachedKey = Buffer.from(hkdfSync('sha256', config.JWT_SECRET, 'secret-santa', 'delivery-address-key', 32));
  }
  return cachedKey;
}

export function encryptJson(value: unknown, key = deliveryKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

export function decryptJson<T>(blob: string, key = deliveryKey()): T {
  const [v, iv, tag, data] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('bad ciphertext');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8'));
}
