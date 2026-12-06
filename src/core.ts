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
    avatarUrl: getGravatarUrl(user.email),
    displayName: user.displayName,
    landingApp: user.landingApp,
  };
}

export function createPasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString(
    "hex",
  );
  return `${salt}:${derivedKey}`;
}

export function verifyPasswordHash(password: string, storedHash: string) {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) {
    return false;
  }

  const derivedKey = scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString(
    "hex",
  );
  const hashBuffer = Buffer.from(hash, "hex");
  const derivedBuffer = Buffer.from(derivedKey, "hex");

  if (hashBuffer.length !== derivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(hashBuffer, derivedBuffer);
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
  "id" | "email" | "role" | "passwordHash" | "sessionVersion"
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
    sessionVersion: user.sessionVersion,
  };
}
