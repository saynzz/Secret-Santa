import type { Group, Membership, Notification, User, WishlistItem, WishLink } from '../db/schema.js';

export type PublicUser = { id: string; name: string; avatarUrl: string | null; deleted: boolean };

export const publicUser = (u: Pick<User, 'id' | 'name' | 'avatarUrl'> & { deletedAt?: Date | null }): PublicUser => ({
  id: u.id,
  name: u.name,
  avatarUrl: u.avatarUrl,
  deleted: Boolean(u.deletedAt),
});

export const me = (u: User) => ({
  id: u.id,
  email: u.email.endsWith('@telegram.local') ? null : u.email,
  name: u.name,
  avatarUrl: u.avatarUrl,
  locale: u.locale,
  telegramLinked: Boolean(u.telegramChatId),
  createdAt: u.createdAt,
});

export const groupSummary = (g: Group, myRole: string, membersCount: number) => ({
  id: g.id,
  name: g.name,
  budget: g.budget,
  currency: g.currency,
  drawAt: g.drawAt,
  exchangeAt: g.exchangeAt,
  status: g.status,
  mode: g.mode,
  place: g.place,
  myRole,
  membersCount,
});

export const wishlistItem = (i: WishlistItem) => ({
  id: i.id,
  title: i.title,
  comment: i.comment,
  url: i.url,
  links: ((i.links ?? []) as unknown[]).map((l) =>
    typeof l === 'string' ? { url: l, price: null } : { url: (l as WishLink).url, price: (l as WishLink).price ?? null },
  ),
  imageUrl: i.imageUrl,
  price: i.price,
  currency: i.currency,
  priority: i.priority,
});

export const wishlist = (m: Pick<Membership, 'dontGift' | 'sizes' | 'interests'>, items: WishlistItem[]) => ({
  items: items.map(wishlistItem),
  dontGift: m.dontGift,
  sizes: m.sizes,
  interests: m.interests,
});

export const notification = (n: Notification) => ({
  id: n.id,
  type: n.type,
  groupId: n.groupId,
  data: n.data,
  read: Boolean(n.readAt),
  createdAt: n.createdAt,
});

export const chatMessage = (
  m: { id: string; fromGiver: boolean; text: string; createdAt: Date; readAt: Date | null },
  viewerIsGiver: boolean,
) => ({
  id: m.id,
  mine: m.fromGiver === viewerIsGiver,
  text: m.text,
  createdAt: m.createdAt,
  read: Boolean(m.readAt),
});

export const thanks = (a: { thanksText: string | null; thanksPhoto: string | null; thankedAt: Date | null }) =>
  a.thankedAt ? { text: a.thanksText, photo: a.thanksPhoto, at: a.thankedAt } : null;
