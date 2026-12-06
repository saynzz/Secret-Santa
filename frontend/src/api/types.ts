export type Locale = 'ru' | 'kk' | 'en';
export type GroupStatus = 'OPEN' | 'DRAWN' | 'REVEALED';
export type MemberRole = 'ORGANIZER' | 'MEMBER';
export type ChatSide = 'recipient' | 'santa';

export interface PublicUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  deleted?: boolean;
}

export interface Me extends PublicUser {
  email: string | null;
  locale: Locale;
  telegramLinked: boolean;
  createdAt: string;
}

export interface AuthOptions {
  telegram: { bot: string } | null;
  support: { url: string } | null;
}

export interface TelegramLoginStart {
  code: string;
  url: string;
  expiresInSec: number;
}

export type TelegramLoginCheck = { status: 'pending' | 'expired' } | ({ status: 'confirmed' } & AuthResponse);

export interface AuthResponse {
  token: string;
  user: Me;
}

export type GroupMode = 'OFFICE' | 'REMOTE';

export interface GroupSummary {
  id: string;
  name: string;
  mode: GroupMode;
  place: string | null;
  budget: number;
  currency: string;
  drawAt: string;
  exchangeAt: string;
  status: GroupStatus;
  myRole: MemberRole;
  membersCount: number;
}

export interface GroupMember extends PublicUser {
  role: MemberRole;
  hasWishlist: boolean | null;
}

export interface GroupDetail extends GroupSummary {
  inviteCode: string;
  organizer: PublicUser;
  members: GroupMember[];
  progress: { total: number; purchased: number; received: number } | null;
  chatUnread: { recipient: number; santa: number } | null;
  lastDrawError: string | null;
  canReveal: boolean;
  canExchangeNow: boolean;
}

export interface InvitePreview {
  groupId: string;
  name: string;
  budget: number;
  currency: string;
  drawAt: string;
  exchangeAt: string;
  status: GroupStatus;
  organizer: PublicUser;
  membersCount: number;
  alreadyMember: boolean;
}

export interface WishLink {
  url: string;
  price: number | null;
}

export interface WishlistItem {
  id: string;
  title: string;
  comment: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  links: WishLink[];
  priority: boolean;
}

export interface LinkPreview {
  url: string;
  title: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  siteName: string | null;
}

export interface Thanks {
  text: string | null;
  photo: string | null;
  at: string;
}

export interface Wishlist {
  items: WishlistItem[];
  dontGift: string | null;
  sizes: string | null;
  interests: string | null;
}

export interface Exclusion {
  id: string;
  userA: PublicUser;
  userB: PublicUser;
}

export interface RecipientInfo {
  mode: GroupMode;
  receiver: PublicUser | null;
  pickupCode: string | null;
  place: string | null;
  wishlist: Wishlist;
  purchased: boolean;
  received: boolean;
  thanks: Thanks | null;
}

export interface GiftIdea {
  title: string;
  why: string;
  approxPrice: number | null;
  searchQuery: string;
}

export interface GiftIdeasResponse {
  ideas: GiftIdea[];
  source: 'ai' | 'fallback';
}

export interface MyGift {
  purchased: boolean;
  received: boolean;
  thanks: Thanks | null;
  mode: GroupMode;
  pickupCode: string | null;
  place: string | null;
}

export interface ChatMessage {
  id: string;
  mine: boolean;
  text: string;
  createdAt: string;
  read: boolean;
}

export type NotificationType =
  | 'draw_done'
  | 'draw_failed'
  | 'chat_from_santa'
  | 'chat_from_recipient'
  | 'exchange_soon'
  | 'progress'
  | 'revealed'
  | 'thanks_received'
  | 'delivery_requested'
  | 'shipment_sent'
  | 'shipment_delivered'
  | 'shipment_delivered_giver'
  | 'shipment_cancelled'
  | 'shipment_accepted'
  | 'pickup_code'
  | 'pickup_code_place';

export interface AppNotification {
  id: string;
  type: NotificationType;
  groupId: string | null;
  data: Record<string, string | number>;
  read: boolean;
  createdAt: string;
}

export interface RevealPair {
  giver: PublicUser;
  receiver: PublicUser;
  purchased: boolean;
  received: boolean;
  thanks: { text: string | null; thumb: string | null; hasPhoto: boolean } | null;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface DeliveryAddress {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  comment?: string | null;
}

export type ShipmentStatus = 'REQUESTED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
export type ParcelSize = 'S' | 'M' | 'L';

export interface Shipment {
  trackingCode: string;
  status: ShipmentStatus;
  parcel: ParcelSize;
  createdAt: string;
  updatedAt: string;
}

export interface OutgoingShipment {
  dropOffCode: string;
  carrier: string;
  status: ShipmentStatus;
  parcel: ParcelSize;
  createdAt: string;
  updatedAt: string;
}

export interface MyDelivery {
  profile: DeliveryAddress | null;
  incoming: Shipment | null;
}

export interface RecipientDelivery {
  available: boolean;
  city: string | null;
  carrier: string;
  shipment: OutgoingShipment | null;
}

export interface CourierShipment extends Shipment {
  dropOffCode: string | null;
  provider: string;
  to: DeliveryAddress | null;
}
