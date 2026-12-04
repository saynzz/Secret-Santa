import { z } from 'zod';

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export function imageDataUrl(maxKb: number) {
  return z
    .string()
    .max(Math.ceil(maxKb * 1024 * 1.37) + 40, `Картинка больше ${maxKb} КБ`)
    .regex(DATA_URL_RE, 'Нужна картинка JPEG, PNG или WebP');
}

export const avatarSchema = imageDataUrl(200);

export const httpUrl = (max = 1000) =>
  z
    .string()
    .trim()
    .max(max)
    .url()
    .refine((u) => /^https?:\/\//i.test(u), 'Нужна ссылка, начинающаяся с http:// или https://');

export const giftPhotoSchema = imageDataUrl(600);

export const giftThumbSchema = imageDataUrl(40);
