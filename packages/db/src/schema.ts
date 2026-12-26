import {
  bigint,
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  jsonb,
  timestamp,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { ChatEvidence, ReportReason } from '@aethelore/shared';

export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey(),
  username: varchar('username', { length: 32 }).unique(),
  email: varchar('email', { length: 128 }).unique(),
  passwordHash: text('password_hash'),
  isGuest: boolean('is_guest').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  upgradedAt: timestamp('upgraded_at', { withTimezone: true }),
});

export const characters = pgTable(
  'characters',
  {
    id: uuid('id').primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 24 }).notNull().unique(),
    level: integer('level').notNull().default(1),
    xp: integer('xp').notNull().default(0),
    gold: integer('gold').notNull().default(250),
    gems: integer('gems').notNull().default(50),
    bagCapacity: integer('bag_capacity').notNull().default(40),
    bankCapacity: integer('bank_capacity').notNull().default(20),
    activeClassId: varchar('active_class_id', { length: 32 }).notNull().default('vanguard'),
    currentMapId: varchar('current_map_id', { length: 32 }).notNull().default('citadel-hub'),
    currentCellId: varchar('current_cell_id', { length: 32 }).notNull().default('Square'),
    appearanceJson: jsonb('appearance_json').$type<Record<string, unknown>>().notNull().default({}),
    equippedJson: jsonb('equipped_json').$type<Record<string, string | null>>().notNull().default({}),
    enhancementsJson: jsonb('enhancements_json').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('characters_account_idx').on(table.accountId),
    uniqueIndex('characters_name_lower_uq').on(sql`lower(${table.name})`),
  ],
);

export const characterClasses = pgTable(
  'character_classes',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    classId: varchar('class_id', { length: 32 }).notNull(),
    classPoints: integer('class_points').notNull().default(0),
    unlocked: boolean('unlocked').notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.classId] })],
);

export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid('id').primaryKey(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    itemId: varchar('item_id', { length: 64 }).notNull(),
    location: varchar('location', { length: 8 }).notNull().default('bag'), // 'bag' | 'bank'
    storageTag: varchar('storage_tag', { length: 16 }).notNull().default('NORMAL'), // 'NORMAL' | 'ARCHIVE_FREE'
    qty: integer('qty').notNull().default(1),
    uniqueItem: boolean('unique_item').notNull().default(false),
    maxStack: integer('max_stack').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('inv_char_item_loc_uq').on(table.characterId, table.itemId, table.location),
    index('inv_char_idx').on(table.characterId),
  ],
);

export const characterQuests = pgTable(
  'character_quests',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    questId: varchar('quest_id', { length: 64 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('active'), // 'active' | 'completed'
    progressJson: jsonb('progress_json').$type<Record<string, number>>().notNull().default({}),
    completedCount: integer('completed_count').notNull().default(0),
    /** Epoch milliseconds; set for daily quests only. */
    lastCompletedAt: bigint('last_completed_at', { mode: 'number' }),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.questId] })],
);

export const characterReputations = pgTable(
  'character_reputations',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    factionId: varchar('faction_id', { length: 32 }).notNull(),
    points: integer('points').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.factionId] })],
);

export const guilds = pgTable(
  'guilds',
  {
    id: uuid('id').primaryKey(),
    name: varchar('name', { length: 32 }).notNull(),
    tag: varchar('tag', { length: 6 }).notNull(),
    leaderId: uuid('leader_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('guilds_name_lower_uq').on(sql`lower(${table.name})`),
    uniqueIndex('guilds_tag_upper_uq').on(sql`upper(${table.tag})`),
    index('guilds_leader_idx').on(table.leaderId),
  ],
);

export const guildMembers = pgTable(
  'guild_members',
  {
    guildId: uuid('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 16 }).notNull().default('member'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.characterId] }),
    uniqueIndex('guild_members_character_uq').on(table.characterId),
  ],
);

export const guildInvites = pgTable(
  'guild_invites',
  {
    guildId: uuid('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    invitedBy: uuid('invited_by')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.characterId] }),
    index('guild_invites_character_idx').on(table.characterId),
  ],
);

export const friendships = pgTable(
  'friendships',
  {
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    friendId: uuid('friend_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.characterId, table.friendId] }),
    index('friendships_friend_idx').on(table.friendId),
  ],
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    fromId: uuid('from_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.fromId, table.toId] }),
    index('friend_requests_to_idx').on(table.toId),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    index('blocks_blocked_idx').on(table.blockedId),
  ],
);

export const playerReports = pgTable(
  'player_reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    reportedId: uuid('reported_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** The name when reported, which may have been the offence. */
    reportedName: varchar('reported_name', { length: 24 }).notNull(),
    reason: varchar('reason', { length: 32 }).$type<ReportReason>().notNull(),
    note: text('note').notNull().default(''),
    evidence: jsonb('evidence').$type<ChatEvidence[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('player_reports_created_idx').on(table.createdAt),
    index('player_reports_reporter_idx').on(table.reporterId, table.createdAt),
    index('player_reports_reported_idx').on(table.reportedId),
  ],
);

export const economyLedger = pgTable(
  'economy_ledger',
  {
    id: uuid('id').primaryKey(),
    idempotencyKey: varchar('idempotency_key', { length: 96 }).unique(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ledger_char_idx').on(table.characterId)],
);
