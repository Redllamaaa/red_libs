// Tables shared by every app. Each app's lib/db/schema.ts re-exports the ones
// it uses and defines its own tables next to them.
import type { Permissions } from "./permissions";
import { THEMES, WATCHLIST_SORTS, WATCHLIST_STATUS_FILTERS } from "./prefs";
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
  theme: text("theme", { enum: THEMES }),
  // Null = en-GB / UTC.
  locale: text("locale"),
  timeZone: text("time_zone"),
  watchlistSort: text("watchlist_sort", { enum: WATCHLIST_SORTS }),
  watchlistStatus: text("watchlist_status", { enum: WATCHLIST_STATUS_FILTERS }),
  // Shown on settings; written at each credentials sign-in.
  lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
  lastSignInIp: text("last_sign_in_ip"),
  lastSignInAgent: text("last_sign_in_agent"),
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

// One row per credentials sign-in; its id rides in the JWT as `sid`. Deleting
// the row signs that device out. Tokens without a sid (issued before this
// table existed) are rejected, so everyone signs in again once after deploy.
export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Copy of users.session_version at sign-in; rows from before a password
    // change or "sign out everywhere" are dead and hidden.
    sessionVersion: integer("session_version").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("user_sessions_user_id_idx").on(table.userId)],
);

// Pending "change my email" requests, confirmed from a link sent to newEmail.
export const emailChangeTokens = pgTable("email_change_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  newEmail: text("new_email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invites = pgTable("invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  role: userRoleEnum("role").notNull().default("viewer"),
  // What the account gets when the invite is accepted. Null = the role's usual access.
  permissions: jsonb("permissions").$type<Permissions>(),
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
export type UserSession = typeof userSessions.$inferSelect;
export type Invite = typeof invites.$inferSelect;
