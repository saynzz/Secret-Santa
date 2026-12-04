import i18n from '../i18n';
import type { ApiErrorBody } from './types';

export const API_URL = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'santa_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setOnUnauthorized = (fn: () => void) => (onUnauthorized = fn);

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'NETWORK', err?.message ?? 'Ошибка сети', err?.details);
  }
  return localizeDeleted(data) as T;
}

function localizeDeleted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(localizeDeleted);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    for (const k in o) o[k] = localizeDeleted(o[k]);
    if (o.deleted === true && typeof o.name === 'string') o.name = i18n.t('common.deletedUser');
  }
  return v;
}
