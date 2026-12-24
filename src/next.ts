// Auth.js config shared by every *.redllamaaa.uk app. The session cookie is
// set on the parent domain, so all apps must agree on what a valid token is.
import NextAuth from "next-auth";
import { CredentialsSignin } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { and, eq, lt } from "drizzle-orm";
import { db } from "./db";
import { userSessions, users } from "./schema";
import {
  createPasswordHash,
  getBootstrapOwnerCredentials,
  safeEqual,
  getGravatarUrl,
  getOrCreateBootstrapUser,
  isSessionVersionCurrent,
  burnPasswordVerify,
  needsRehash,
  normalizeEmail,
  verifyPasswordHash,
} from "./core";
import { verifyTurnstileToken } from "./turnstile";
import { clientIp, isRateLimited } from "./rate-limit";

const isProd = process.env.NODE_ENV === "production";

const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
// lastSeenAt is only rewritten when older than this, to keep reads cheap.
const TOUCH_AFTER_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// Surfaces as `code: "rate_limited"` from the client signIn() call.
class LoginRateLimited extends CredentialsSignin {
  code = "rate_limited";
}

// The captcha is checked before the account is looked up, so this says nothing about whether one exists.
class LoginCaptchaFailed extends CredentialsSignin {
  code = "captcha_failed";
}

// Every token must carry the id of a user_sessions row, so each can be revoked.
// Also drops this user's rows idle longer than a JWT lives; they're already dead.
async function startSession(
  userId: string,
  sessionVersion: number,
  ip: string | null,
  userAgent: string | null,
) {
  await db
    .delete(userSessions)
    .where(
      and(
        eq(userSessions.userId, userId),
        lt(userSessions.lastSeenAt, new Date(Date.now() - SESSION_MAX_AGE_MS)),
      ),
    );
  const [row] = await db
    .insert(userSessions)
    .values({ userId, sessionVersion, ip, userAgent })
    .returning({ id: userSessions.id });
  return row.id;
}

function findUserByEmail(email: string) {
  return db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1)
    .then(([user]) => user ?? null);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET,
  // JWTs can't be revoked individually (only via session_version), so keep them short.
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_MS / 1000 },
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: isProd ? "__Secure-authjs.session-token" : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
        domain: isProd ? ".redllamaaa.uk" : undefined,
      },
    },
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        captchaToken: { label: "Captcha Token", type: "text" },
      },
      async authorize(credentials, request) {
        const email = normalizeEmail((credentials?.email as string) ?? "");
        const password = (credentials?.password as string) ?? "";
        const captchaToken = (credentials?.captchaToken as string) ?? "";

        if (!email || !password || !captchaToken) {
          return null;
        }

        const ip = clientIp(request.headers);
        const agent = request.headers.get("user-agent")?.slice(0, 300) ?? null;
        if (!(await verifyTurnstileToken(captchaToken, ip))) {
          throw new LoginCaptchaFailed();
        }

        // Counted before the user lookup so unknown emails and the bootstrap
        // path are throttled too, and a correct password can't slip through.
        const keys = [`login:email:${email}`, ...(ip ? [`login:ip:${ip}`] : [])];
        if (await isRateLimited(keys, LOGIN_LIMIT, LOGIN_WINDOW_MS)) {
          throw new LoginRateLimited();
        }

        const user = await findUserByEmail(email);

        if (!user) {
          burnPasswordVerify(password); // same cost as the known-email path
          const bootstrap = getBootstrapOwnerCredentials();
          if (
            !bootstrap ||
            !safeEqual(bootstrap.email, email) ||
            !safeEqual(bootstrap.password, password)
          ) {
            return null;
          }

          const bootstrapUser = await getOrCreateBootstrapUser(
            email,
            password,
            async () => {
              const [createdUser] = await db
                .insert(users)
                .values({
                  email,
                  passwordHash: createPasswordHash(password),
                  role: "admin",
                })
                .onConflictDoNothing({ target: users.email })
                .returning();
              return createdUser ?? null;
            },
            findUserByEmail,
          );
          if (!bootstrapUser) return null;
          return {
            ...bootstrapUser,
            sid: await startSession(bootstrapUser.id, bootstrapUser.sessionVersion, ip, agent),
          };
        }

        if (!verifyPasswordHash(password, user.passwordHash)) {
          return null;
        }

        // Upgrade legacy hashes while we hold the plaintext, and record the sign-in.
        await db
          .update(users)
          .set({
            ...(needsRehash(user.passwordHash) && {
              passwordHash: createPasswordHash(password),
            }),
            lastSignInAt: new Date(),
            lastSignInIp: ip,
            lastSignInAgent: agent,
          })
          .where(eq(users.id, user.id));

        return {
          id: user.id,
          email: user.email,
          role: user.role,
          permissions: user.permissions,
          sessionVersion: user.sessionVersion,
          sid: await startSession(user.id, user.sessionVersion, ip, agent),
        };
      },
    }),
  ],
  callbacks: {
    async session({ session, token }) {
      if (session.user) {
        if (typeof token.sub === "string") {
          session.user.id = token.sub;
        }
        if (typeof token.email === "string") {
          session.user.email = token.email;
          session.user.avatarUrl = getGravatarUrl(token.email);
        }
        if (token.role) {
          session.user.role = token.role;
        }
        session.user.permissions = token.permissions ?? {};
        session.user.displayName = token.displayName ?? null;
        session.user.landingApp = token.landingApp ?? null;
        session.user.theme = token.theme ?? null;
        session.user.locale = token.locale ?? null;
        session.user.timeZone = token.timeZone ?? null;
        session.user.watchlistSort = token.watchlistSort ?? null;
        session.user.watchlistStatus = token.watchlistStatus ?? null;
      }
      session.sessionId = token.sid;
      return session;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.email = user.email;
        token.role = user.role;
        token.permissions = user.permissions;
        token.sessionVersion = user.sessionVersion;
        token.sid = user.sid;
        return token;
      }

      // Every request re-reads the user, so role changes apply immediately
      // and a password reset (which bumps session_version) ends old sessions.
      if (
        typeof token.sub !== "string" ||
        !Number.isSafeInteger(token.sessionVersion)
      ) {
        return null;
      }

      // Tokens from before sessions existed carry no sid: they must sign in again.
      if (typeof token.sid !== "string" || !UUID.test(token.sid)) return null;

      const [currentUser] = await db
        .select({
          email: users.email,
          role: users.role,
          permissions: users.permissions,
          sessionVersion: users.sessionVersion,
          displayName: users.displayName,
          landingApp: users.landingApp,
          theme: users.theme,
          locale: users.locale,
          timeZone: users.timeZone,
          watchlistSort: users.watchlistSort,
          watchlistStatus: users.watchlistStatus,
          sessionRowId: userSessions.id,
          lastSeenAt: userSessions.lastSeenAt,
        })
        .from(users)
        // No match = this device's session was revoked.
        .leftJoin(
          userSessions,
          and(eq(userSessions.id, token.sid), eq(userSessions.userId, users.id)),
        )
        .where(eq(users.id, token.sub))
        .limit(1);

      if (
        !currentUser ||
        !isSessionVersionCurrent(token.sessionVersion, currentUser.sessionVersion)
      ) {
        return null;
      }

      if (!currentUser.sessionRowId) return null; // revoked
      if (Date.now() - (currentUser.lastSeenAt?.getTime() ?? 0) > TOUCH_AFTER_MS) {
        await db
          .update(userSessions)
          .set({ lastSeenAt: new Date() })
          .where(eq(userSessions.id, token.sid));
      }

      token.email = currentUser.email;
      token.role = currentUser.role;
      token.permissions = currentUser.permissions;
      token.displayName = currentUser.displayName;
      token.landingApp = currentUser.landingApp;
      token.theme = currentUser.theme;
      token.locale = currentUser.locale;
      token.timeZone = currentUser.timeZone;
      token.watchlistSort = currentUser.watchlistSort;
      token.watchlistStatus = currentUser.watchlistStatus;
      return token;
    },
  },
});
