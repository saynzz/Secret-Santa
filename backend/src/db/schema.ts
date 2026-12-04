import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export type WishLink = { url: string; price: number | null };

const ts = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid('id').primaryKey().defaultRandom();

export const groupStatus = pgEnum('group_status', [
  'OPEN',
  'DRAWN',
  'REVEALED',
]);
export const memberRole = pgEnum('member_role', ['ORGANIZER', 'MEMBER']);

export const groupMode = pgEnum('group_mode', ['OFFICE', 'REMOTE']);

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  locale: text('locale').notNull().default('ru'),
  telegramChatId: text('telegram_chat_id').unique(),
  telegramLinkCode: text('telegram_link_code').unique(),
  deletedAt: ts('deleted_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const groups = pgTable(
  'groups',
  {
    id: id(),
    name: text('name').notNull(),
    budget: integer('budget').notNull(),
    currency: text('currency').notNull().default('KZT'),
    drawAt: ts('draw_at').notNull(),
    exchangeAt: ts('exchange_at').notNull(),
    inviteCode: text('invite_code').notNull().unique(),
    status: groupStatus('status').notNull().default('OPEN'),
    mode: groupMode('mode').notNull().default('REMOTE'),
    place: text('place'),
    codesSentAt: ts('codes_sent_at'),
    organizerId: uuid('organizer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastDrawError: text('last_draw_error'),
    reminderSentAt: ts('reminder_sent_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('groups_status_draw_at_idx').on(t.status, t.drawAt)],
);

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRole('role').notNull().default('MEMBER'),
    dontGift: text('dont_gift'),
    sizes: text('sizes'),
    interests: text('interests'),
    joinedAt: ts('joined_at').notNull().defaultNow(),
  },
  (t) => [unique('memberships_group_user').on(t.groupId, t.userId)],
);

export const wishlistItems = pgTable('wishlist_items', {
  id: id(),
  membershipId: uuid('membership_id')
    .notNull()
    .references(() => memberships.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  comment: text('comment'),
  url: text('url'),
  links: jsonb('links').$type<WishLink[]>().notNull().default([]),
  imageUrl: text('image_url'),
  price: integer('price'),
  currency: text('currency'),
  priority: boolean('priority').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const exclusions = pgTable(
  'exclusions',
  {
    id: id(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userAId: uuid('user_a_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userBId: uuid('user_b_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [unique('exclusions_pair').on(t.groupId, t.userAId, t.userBId)],
);

export const assignments = pgTable(
  'assignments',
  {
    id: id(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    giverId: uuid('giver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    receiverId: uuid('receiver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purchasedAt: ts('purchased_at'),
    receivedAt: ts('received_at'),
    thanksText: text('thanks_text'),
    thanksPhoto: text('thanks_photo'),
    thanksThumb: text('thanks_thumb'),
    thankedAt: ts('thanked_at'),
    pickupCode: text('pickup_code'),
  },
  (t) => [
    unique('assignments_group_giver').on(t.groupId, t.giverId),
    unique('assignments_group_receiver').on(t.groupId, t.receiverId),
    unique('assignments_group_pickup_code').on(t.groupId, t.pickupCode),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: id(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    fromGiver: boolean('from_giver').notNull(),
    text: text('text').notNull(),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('messages_assignment_created_idx').on(t.assignmentId, t.createdAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    groupId: uuid('group_id').references(() => groups.id, { onDelete: 'cascade' }),
    data: jsonb('data').$type<Record<string, string | number>>().notNull().default({}),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('notifications_user_created_idx').on(t.userId, t.createdAt)],
);

export const deliveryProfiles = pgTable('delivery_profiles', {
  id: id(),
  membershipId: uuid('membership_id')
    .notNull()
    .unique()
    .references(() => memberships.id, { onDelete: 'cascade' }),
  city: text('city').notNull(),
  secret: text('secret').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const shipmentStatus = pgEnum('shipment_status', ['REQUESTED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED']);

export const shipments = pgTable('shipments', {
  id: id(),
  assignmentId: uuid('assignment_id')
    .notNull()
    .unique()
    .references(() => assignments.id, { onDelete: 'cascade' }),
  trackingCode: text('tracking_code').notNull().unique(),
  dropOffCode: text('drop_off_code').unique(),
  provider: text('provider').notNull().default('demo'),
  status: shipmentStatus('status').notNull().default('REQUESTED'),
  parcel: text('parcel').notNull().default('M'),
  fromSecret: text('from_secret'),
  toSecret: text('to_secret'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type WishlistItem = typeof wishlistItems.$inferSelect;
export type Assignment = typeof assignments.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type DeliveryProfile = typeof deliveryProfiles.$inferSelect;
export type Shipment = typeof shipments.$inferSelect;
