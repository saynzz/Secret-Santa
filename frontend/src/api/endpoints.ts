import { API_URL, ApiError, request } from './client';
import type {
  AppNotification,
  AuthOptions,
  AuthResponse,
  TelegramLoginCheck,
  TelegramLoginStart,
  ChatMessage,
  ChatSide,
  CourierShipment,
  DeliveryAddress,
  Exclusion,
  GiftIdeasResponse,
  GroupDetail,
  GroupSummary,
  InvitePreview,
  LinkPreview,
  Locale,
  Me,
  MyDelivery,
  OutgoingShipment,
  ParcelSize,
  RecipientDelivery,
  Shipment,
  ShipmentStatus,
  MyGift,
  RecipientInfo,
  RevealPair,
  Wishlist,
  WishlistItem,
  WishLink,
} from './types';

const get = <T>(p: string) => request<T>('GET', p);
const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
const put = <T>(p: string, b: unknown) => request<T>('PUT', p, b);
const patch = <T>(p: string, b: unknown) => request<T>('PATCH', p, b);
const del = (p: string) => request<void>('DELETE', p);

export type GroupInput = {
  name: string;
  budget: number;
  currency?: string;
  drawAt: string;
  exchangeAt: string;
  mode?: 'OFFICE' | 'REMOTE';
  place?: string | null;
};

export type WishlistItemInput = {
  title: string;
  comment?: string | null;
  url?: string | null;
  imageUrl?: string | null;
  price?: number | null;
  currency?: string | null;
  links?: WishLink[];
  priority?: boolean;
};

export const api = {
  auth: {
    register: (b: { email: string; password: string; name: string; locale?: Locale }) =>
      post<AuthResponse>('/auth/register', b),
    login: (b: { email: string; password: string }) => post<AuthResponse>('/auth/login', b),
    options: () => get<AuthOptions>('/auth/options'),
    telegramStart: () => post<TelegramLoginStart>('/auth/telegram/start'),
    telegramCheck: (code: string) => post<TelegramLoginCheck>('/auth/telegram/check', { code }),
  },

  me: {
    get: () => get<Me>('/me'),
    update: (b: { name?: string; avatarUrl?: string | null; locale?: Locale }) => patch<Me>('/me', b),
    delete: () => del('/me'),
    telegramLink: () => post<{ url: string }>('/me/telegram/link'),
    telegramUnlink: () => del('/me/telegram'),
  },

  groups: {
    list: () => get<GroupSummary[]>('/groups'),
    get: (id: string) => get<GroupDetail>(`/groups/${id}`),
    create: (b: GroupInput) => post<GroupSummary & { inviteCode: string }>('/groups', b),
    update: (id: string, b: Partial<GroupInput>) => patch<GroupSummary>(`/groups/${id}`, b),
    delete: (id: string) => del(`/groups/${id}`),
    leave: (id: string) => post<void>(`/groups/${id}/leave`),
    removeMember: (id: string, userId: string) => del(`/groups/${id}/members/${userId}`),
    regenerateInvite: (id: string) => post<{ inviteCode: string }>(`/groups/${id}/invite-code`),
  },

  invites: {
    preview: (code: string) => get<InvitePreview>(`/invites/${code}`),
    join: (code: string) => post<{ groupId: string }>(`/invites/${code}/join`),
  },

  exclusions: {
    list: (groupId: string) => get<Exclusion[]>(`/groups/${groupId}/exclusions`),
    add: (groupId: string, userAId: string, userBId: string) =>
      post<{ id: string }>(`/groups/${groupId}/exclusions`, { userAId, userBId }),
    remove: (groupId: string, exclusionId: string) => del(`/groups/${groupId}/exclusions/${exclusionId}`),
  },

  draw: {
    check: (groupId: string) => post<{ ok: true; participants: number }>(`/groups/${groupId}/draw/check`),
    run: (groupId: string) => post<{ ok: true; participants: number }>(`/groups/${groupId}/draw`),
  },

  wishlist: {
    get: (groupId: string) => get<Wishlist>(`/groups/${groupId}/wishlist`),
    updateMeta: (groupId: string, b: { dontGift?: string | null; sizes?: string | null; interests?: string | null }) =>
      put<Wishlist>(`/groups/${groupId}/wishlist`, b),
    addItem: (groupId: string, b: WishlistItemInput) =>
      post<WishlistItem>(`/groups/${groupId}/wishlist/items`, b),
    updateItem: (groupId: string, itemId: string, b: Partial<WishlistItemInput>) =>
      patch<WishlistItem>(`/groups/${groupId}/wishlist/items/${itemId}`, b),
    removeItem: (groupId: string, itemId: string) => del(`/groups/${groupId}/wishlist/items/${itemId}`),
  },

  gifts: {
    recipient: (groupId: string) => get<RecipientInfo>(`/groups/${groupId}/recipient`),
    setPurchased: (groupId: string, purchased: boolean) =>
      put<{ purchased: boolean }>(`/groups/${groupId}/recipient/purchased`, { purchased }),
    ideas: (groupId: string, b: { hint?: string; useChat?: boolean } = {}) =>
      post<GiftIdeasResponse>(`/groups/${groupId}/recipient/gift-ideas`, b),
    myGift: (groupId: string) => get<MyGift>(`/groups/${groupId}/my-gift`),
    setReceived: (groupId: string, received: boolean) =>
      put<{ received: boolean }>(`/groups/${groupId}/my-gift/received`, { received }),
    thank: (groupId: string, b: { text: string; photo?: string | null; thumb?: string | null }) =>
      put<MyGift>(`/groups/${groupId}/my-gift/thanks`, b),
  },

  chat: {
    list: (groupId: string, side: ChatSide, before?: string) =>
      get<{ messages: ChatMessage[]; hasMore: boolean }>(
        `/groups/${groupId}/chat/${side}${before ? `?before=${encodeURIComponent(before)}` : ''}`,
      ),
    send: (groupId: string, side: ChatSide, text: string) =>
      post<ChatMessage>(`/groups/${groupId}/chat/${side}`, { text }),
    markRead: (groupId: string, side: ChatSide) =>
      post<{ updated: number }>(`/groups/${groupId}/chat/${side}/read`),
  },

  reveal: {
    run: (groupId: string) => post<{ ok: true }>(`/groups/${groupId}/reveal`),
    exchangeNow: (groupId: string) => post<{ ok: true; exchangeAt: string }>(`/groups/${groupId}/exchange-now`),
    pairs: (groupId: string) => get<RevealPair[]>(`/groups/${groupId}/reveal`),
    photo: (groupId: string, giverId: string) => get<{ photo: string }>(`/groups/${groupId}/reveal/${giverId}/photo`),
  },

  linkPreview: (url: string) => post<LinkPreview>('/link-preview', { url }),

  delivery: {
    me: (groupId: string) => get<MyDelivery>(`/groups/${groupId}/delivery/me`),
    saveMe: (groupId: string, b: DeliveryAddress) => put<{ profile: DeliveryAddress }>(`/groups/${groupId}/delivery/me`, b),
    deleteMe: (groupId: string) => del(`/groups/${groupId}/delivery/me`),
    recipient: (groupId: string) => get<RecipientDelivery>(`/groups/${groupId}/delivery/recipient`),
    ask: (groupId: string) => post<{ ok: true }>(`/groups/${groupId}/delivery/recipient/ask`),
    ship: (groupId: string, parcel: ParcelSize) => post<OutgoingShipment>(`/groups/${groupId}/delivery/recipient/ship`, { parcel }),
    cancel: (groupId: string) => post<OutgoingShipment>(`/groups/${groupId}/delivery/recipient/cancel`),
  },

  courier: {
    list: (token: string) => courierRequest<CourierShipment[]>(token, 'GET', '/courier/shipments'),
    setStatus: (token: string, code: string, status: Exclude<ShipmentStatus, 'REQUESTED'>) =>
      courierRequest<Shipment>(token, 'POST', `/courier/shipments/${code}/status`, { status }),
  },

  notifications: {
    list: () => get<{ items: AppNotification[]; unread: number }>('/notifications'),
    readAll: () => post<{ ok: true }>('/notifications/read-all'),
    read: (id: string) => post<{ ok: true }>(`/notifications/${id}/read`),
  },
};

async function courierRequest<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: { 'x-courier-token': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'NETWORK', data?.error?.message ?? 'Ошибка сети');
  return data as T;
}
