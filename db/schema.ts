import { pgTable, uuid, varchar, text, integer, timestamp, jsonb } from 'drizzle-orm/pg-core';

// Existing tables (assumed to already exist in the file - preserving them)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  created_at: timestamp('created_at').notNull().defaultNow(),
  updated_at: timestamp('updated_at').notNull().defaultNow(),
});

export const personas = pgTable('personas', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id').notNull().references(() => users.id),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  model: varchar('model', { length: 64 }),
  config: jsonb('config'),
  created_at: timestamp('created_at').notNull().defaultNow(),
  updated_at: timestamp('updated_at').notNull().defaultNow(),
});

export const relay_sessions = pgTable('relay_sessions', {
  id:               uuid('id').primaryKey().defaultRandom(),
  user_id:          uuid('user_id').notNull().references(() => users.id),
  persona_id:       uuid('persona_id').references(() => personas.id),
  source_model:     varchar('source_model', { length: 64 }).notNull(),
  target_model:     varchar('target_model', { length: 64 }).notNull(),
  status:           varchar('status', { length: 32 }).notNull(),
  snapshot_hash:    varchar('snapshot_hash', { length: 64 }),
  context_snapshot: jsonb('context_snapshot'),
  error_message:    text('error_message'),
  started_at:       timestamp('started_at').notNull().defaultNow(),
  completed_at:     timestamp('completed_at'),
  duration_ms:      integer('duration_ms'),
});