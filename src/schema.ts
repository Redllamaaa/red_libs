// Tables shared by every app. Each app's lib/db/schema.ts re-exports the ones
// it uses and defines its own tables next to them.
import type { Permissions } from "./permissions";
import { boolean, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "editor", "viewer"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  // Bumped on password reset; tokens carrying an older value are rejected.
  sessionVersion: integer("session_version").notNull().default(0),
  role: userRoleEnum("role").notNull().default("viewer"),
  // Per-section access (see permissions.ts). Missing key = none; admin ignores it.
  permissions: jsonb("permissions").$type<Permissions>().notNull().default({}),
  // Preferences, edited on redllamaaa.uk/settings.
  displayName: text("display_name"),
  landingApp: text("landing_app", { enum: ["home", "watchlist", "dashboard"] }),
  notifyPasswordChange: boolean("notify_password_change").notNull().default(true),
  notifyInviteClaimed: boolean("notify_invite_claimed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const invites = pgTable("invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  role: userRoleEnum("role").notNull().default("viewer"),
  tokenHash: text("token_hash").notNull().unique(),
  emailStatus: text("email_status", {
    enum: ["pending", "sent", "failed"],
  })
    .notNull()
    .default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  claimedUserId: uuid("claimed_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdByUserId: uuid("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: text("key").notNull(),
    count: integer("count").notNull(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true })
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.key] }),
    index("rate_limit_buckets_window_started_at_idx").on(table.windowStartedAt),
  ],
);

export type User = typeof users.$inferSelect;
export type Invite = typeof invites.$inferSelect;
