// Sends an app's server errors to Discord. Use from instrumentation.ts; does nothing without DISCORD_ALERT_WEBHOOK.
import { AsyncLocalStorage } from "node:async_hooks";
import type { Instrumentation } from "next";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { after } from "next/server";
import { normalizeAppPath } from "next/dist/shared/lib/router/utils/app-paths";
import { classify, describe, fingerprint, postAlert, type Severity } from "./alerts-core";
import { isRateLimited } from "./rate-limit";
import { SITE_URLS } from "./sites";

type Limiter = typeof isRateLimited;
const WINDOW_MS = 10 * 60_000;

export function memoryLimiter(): Limiter {
  const buckets = new Map<string, { count: number; startedAt: number }>();
  return async (keys, limit, windowMs) => {
    const now = Date.now();
    for (const [key, b] of buckets) if (now - b.startedAt > windowMs) buckets.delete(key);
    return keys
      .map((key) => {
        const b = buckets.get(key) ?? { count: 0, startedAt: now };
        b.count++;
        buckets.set(key, b);
        return b.count > limit;
      })
      .includes(true);
  };
}

// The shared counter lives in Neon, which may be the very thing that is down.
// ponytail: the fallback counts per server instance, so an outage can post a few duplicates.
export function resilient(primary: Limiter, timeoutMs = 2000): Limiter {
  const memory = memoryLimiter();
  let skipUntil = 0;
  return async (...args) => {
    if (Date.now() < skipUntil) return memory(...args);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      });
      return await Promise.race([primary(...args), timeout]);
    } catch {
      skipUntil = Date.now() + 60_000;
      return memory(...args);
    } finally {
      clearTimeout(timer);
    }
  };
}

// The first of an error posts, its 10th within the window pings, the rest are dropped.
export async function decide(fp: string, severity: Severity, limited: Limiter): Promise<"post" | "ping" | "skip"> {
  if (severity === "ignore") return "skip";
  const ping = async () => ((await limited([`alert:pinged:${fp}`], 1, WINDOW_MS)) ? "skip" : "ping");
  if (severity === "ping") return ping();
  const repeat = await limited([`alert:first:${fp}`], 1, WINDOW_MS);
  const many = await limited([`alert:many:${fp}`], 9, WINDOW_MS);
  return many ? ping() : repeat ? "skip" : "post";
}

const limiter = resilient(isRateLimited);
const sending = new AsyncLocalStorage<true>(); // errors logged by the alert code itself are not alerts
const reported = new WeakSet<object>(); // Next logs an uncaught error and passes it to onRequestError too

const SITES: Record<string, string> = { Website: SITE_URLS.home, Dashboard: SITE_URLS.dashboard, Watchlist: SITE_URLS.watchlist };

// The route pattern only ("/invite/[token]"): real paths can hold invite and reset tokens.
function locate(source: string, route: string) {
  const address = `${SITES[source] ?? ""}${normalizeAppPath(route)}`;
  const opens = address.startsWith("https://") && !/\[|\/api\/|\/_/.test(address);
  return { line: `Page: ${opens ? address : address.replace("https://", "")}`, url: opens ? address : undefined };
}

async function send(source: string, text: string, route?: string) {
  if (!process.env.DISCORD_ALERT_WEBHOOK) return;
  await sending.run(true, async () => {
    try {
      const severity = classify(text);
      const action = await decide(fingerprint(source, text), severity, limiter);
      if (action === "skip") return;
      // Whatever goes wrong, at most 20 silent messages per window from each app. Pings always go through.
      if (action === "post" && (await limiter([`alert:total:${source}`], 20, WINDOW_MS))) return;
      const title = text.split("\n")[0];
      const where = route ? locate(source, route) : undefined;
      await postAlert({
        source,
        title: action === "ping" && severity === "quiet" ? `10 times in 10 minutes: ${title}` : title,
        detail: where ? `${where.line}\n${text}` : text,
        url: where?.url,
        ping: action === "ping",
        tone: action === "ping" ? "bad" : "warn",
      });
    } catch {
      // Alerts must never break the app.
    }
  });
}

let installed = false;

/** Mirrors console.error to Discord: nearly every route catches its errors and logs them this way. */
export function installAlerts(source: string) {
  if (installed) return;
  installed = true;
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    if (sending.getStore()) return;
    const route = workAsyncStorage.getStore()?.route; // read now: it may be gone by the time this sends
    const run = () => {
      if (args.some((a) => a instanceof Error && reported.has(a))) return;
      return send(source, describe(args), route);
    };
    try {
      after(run); // keeps the Worker or function alive until it is sent, without delaying the response
    } catch {
      // Outside a request, or an uncaught error: onRequestError is about to report that one, with its route.
      setTimeout(() => void run(), 50);
    }
  };
}

export const requestErrorReporter =
  (source: string): Instrumentation.onRequestError =>
  async (error, _request, context) => {
    if (error instanceof Error) reported.add(error);
    await send(source, describe([error]), context.routePath);
  };
