import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET должен быть не короче 16 символов'),
  PORT: z.coerce.number().default(3000),
  FRONTEND_URL: z.string().optional(),
  RAILWAY_PUBLIC_DOMAIN: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_BOT_USERNAME: z.string().optional().default(''),
  TELEGRAM_API_BASE: z.string().optional().default('https://api.telegram.org'),
  TELEGRAM_SUPPORT_CHAT_ID: z.string().optional().default(''),
  REMINDER_DAYS_BEFORE: z.coerce.number().default(3),
  DATABASE_SSL: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  STATIC_DIR: z.string().optional().default(''),
  DELIVERY_KEY: z.string().optional().default(''),
  COURIER_TOKEN: z.string().optional().default(''),
  DELIVERY_PROVIDER: z.string().optional().default('demo'),
  AI_PROVIDER: z.enum(['anthropic', 'openai']).default('anthropic'),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().optional().default(''),
  AI_BASE_URL: z.string().optional().default(''),
});

const parsed = schema.parse(process.env);

export const config = {
  ...parsed,
  FRONTEND_URL:
    parsed.FRONTEND_URL?.trim() ||
    (parsed.RAILWAY_PUBLIC_DOMAIN ? `https://${parsed.RAILWAY_PUBLIC_DOMAIN}` : 'http://localhost:5173'),
};
