import { z, type ZodTypeAny } from 'zod';
import { badRequest, notFound } from './errors.js';

export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest('VALIDATION_ERROR', 'Проверьте поля формы', r.error.flatten().fieldErrors);
  }
  return r.data;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID_RE.test(s);

export function ids<K extends string>(params: unknown, ...keys: K[]): Record<K, string> {
  const p = (params ?? {}) as Record<string, unknown>;
  const out = {} as Record<K, string>;
  for (const k of keys) {
    if (!isUuid(p[k])) throw notFound();
    out[k] = p[k] as string;
  }
  return out;
}

export const uuidSchema = z.string().regex(UUID_RE, 'Некорректный id');
