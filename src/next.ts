// Auth.js config shared by every *.redllamaaa.uk app. The session cookie is
// set on the parent domain, so all apps must agree on what a valid token is.
import NextAuth from "next-auth";
import { CredentialsSignin } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { users } from "./schema";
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

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// Surfaces as `code: "rate_limited"` from the client signIn() call.
class LoginRateLimited extends CredentialsSignin {
  code = "rate_limited";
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
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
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
        if (!(await verifyTurnstileToken(captchaToken, ip))) {
          return null;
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

          return getOrCreateBootstrapUser(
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
        }

        if (!verifyPasswordHash(password, user.passwordHash)) {
          return null;
        }

        // Upgrade legacy hashes while we hold the plaintext.
        if (needsRehash(user.passwordHash)) {
          await db
            .update(users)
            .set({ passwordHash: createPasswordHash(password) })
            .where(eq(users.id, user.id));
        }

        return {
          id: user.id,
          email: user.email,
          role: user.role,
          permissions: user.permissions,
          sessionVersion: user.sessionVersion,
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
      }
      return session;
    },
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.email = user.email;
        token.role = user.role;
        token.permissions = user.permissions;
        token.sessionVersion = user.sessionVersion;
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

      const [currentUser] = await db
        .select({
          email: users.email,
          role: users.role,
          permissions: users.permissions,
          sessionVersion: users.sessionVersion,
          displayName: users.displayName,
          landingApp: users.landingApp,
        })
        .from(users)
        .where(eq(users.id, token.sub))
        .limit(1);

      if (
        !currentUser ||
        !isSessionVersionCurrent(token.sessionVersion, currentUser.sessionVersion)
      ) {
        return null;
      }

      token.email = currentUser.email;
      token.role = currentUser.role;
      token.permissions = currentUser.permissions;
      token.displayName = currentUser.displayName;
      token.landingApp = currentUser.landingApp;
      return token;
    },
  },
});
