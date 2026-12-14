// Framework-free auth helpers: hashing, tokens, roles. Safe to unit test.
import { randomBytes, scryptSync, createHash, timingSafeEqual } from "crypto";
import type { User } from "./schema";
import type { UserRole, PublicUser } from "./types";

export type { PublicUser };

const PASSWORD_KEY_LENGTH = 64;

// Constant-time string compare (hashing first equalises lengths).
export function safeEqual(a: string, b: string) {
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(a), h(b));
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function getGravatarUrl(email: string, size = 64) {
  const hash = createHash("sha256").update(normalizeEmail(email)).digest("hex");

  return `https://gravatar.com/avatar/${hash}?s=${size}&d=mp`;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
    avatarUrl: getGravatarUrl(user.email),
    displayName: user.displayName,
    landingApp: user.landingApp,
    theme: user.theme,
    locale: user.locale,
    timeZone: user.timeZone,
    watchlistSort: user.watchlistSort,
    watchlistStatus: user.watchlistStatus,
  };
}

// Stored as `scrypt$N$r$p$salt$hash`. Legacy hashes are `salt:hash` (N=16384, r=8, p=1).
// Params follow OWASP's scrypt minimum (N=2^15, r=8, p=3: ~32MB, fits Workers).
const SCRYPT = { N: 32768, r: 8, p: 3 };
const LEGACY_SCRYPT = { N: 16384, r: 8, p: 1 };

function derive(password: string, salt: string, o: typeof SCRYPT) {
  return scryptSync(password, salt, PASSWORD_KEY_LENGTH, {
    ...o,
    maxmem: 256 * o.N * o.r,
  });
}

export function createPasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const { N, r, p } = SCRYPT;
  return `scrypt$${N}$${r}$${p}$${salt}$${derive(password, salt, SCRYPT).toString("hex")}`;
}

export function verifyPasswordHash(password: string, storedHash: string) {
  let params = LEGACY_SCRYPT;
  let salt: string | undefined;
  let hash: string | undefined;

  if (storedHash.startsWith("scrypt$")) {
    const [, n, r, p, s, h] = storedHash.split("$");
    // Only our current params, so a tampered row can't pick its own cost.
    if (Number(n) !== SCRYPT.N || Number(r) !== SCRYPT.r || Number(p) !== SCRYPT.p) {
      return false;
    }
    params = SCRYPT;
    [salt, hash] = [s, h];
  } else {
    [salt, hash] = storedHash.split(":");
  }
  if (!salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  const actual = derive(password, salt, params);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function needsRehash(storedHash: string) {
  return !storedHash.startsWith(`scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$`);
}

// Run on the unknown-email path so it costs the same as a real verify.
// Built on first use, not at import: client components import isAdminRole from
// this file, and a top-level scrypt call would run (and crash) in the browser.
let dummyHash: string | undefined;
export function burnPasswordVerify(password: string) {
  dummyHash ??= createPasswordHash(randomBytes(16).toString("hex"));
  verifyPasswordHash(password, dummyHash);
}

export function createToken() {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function isSessionVersionCurrent(
  tokenVersion: unknown,
  currentVersion: number,
) {
  return Number.isSafeInteger(tokenVersion) && tokenVersion === currentVersion;
}

// The session cookie is shared by every *.redllamaaa.uk app and is SameSite=Lax,
// so a page on any sibling subdomain could make credentialed requests. Only
// same-origin browser requests (or non-browser ones, which send neither
// header) may use it.
export function isCrossSiteRequest(headers: { get(name: string): string | null }) {
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite !== "same-origin" && fetchSite !== "none";

  const origin = headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== headers.get("host");
  } catch {
    return true; // "Origin: null" from sandboxed or opaque contexts
  }
}

export function isAuthorized(role: UserRole) {
  return role === "admin" || role === "editor";
}

export function isAdminRole(role: UserRole): role is "admin" {
  return role === "admin";
}

export function getBootstrapOwnerCredentials() {
  const email = process.env.WATCHLIST_OWNER_EMAIL;
  const password = process.env.WATCHLIST_OWNER_PASSWORD;

  if (!email || !password) {
    return null;
  }

  return {
    email: normalizeEmail(email),
    password,
  };
}

type BootstrapUser = Pick<
  User,
  "id" | "email" | "role" | "permissions" | "passwordHash" | "sessionVersion"
>;

// First login with the owner credentials creates the admin. `create` must
// insert-or-do-nothing; if two logins race, the loser looks the row up and
// is accepted only if its password matches the winner's.
export async function getOrCreateBootstrapUser(
  email: string,
  password: string,
  create: () => Promise<BootstrapUser | null>,
  find: (email: string) => Promise<BootstrapUser | null>,
) {
  const user =
    (await create()) ??
    (await find(email).then((raced) =>
      raced && verifyPasswordHash(password, raced.passwordHash) ? raced : null,
    ));
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.permissions ?? {},
    sessionVersion: user.sessionVersion,
  };
}
