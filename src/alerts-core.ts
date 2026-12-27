// What an alert says and how serious it is. No next or db imports: the dashboard's cron and the tests load it too.
export type Severity = "ping" | "quiet" | "ignore";
export type Alert = {
  source: string;
  title: string;
  detail?: string;
  ping: boolean;
  tone: "bad" | "warn" | "ok";
  url?: string;
};

const MAX_TEXT = 1500;
const COLORS = { bad: 0xdc2626, warn: 0xf59e0b, ok: 0x16a34a };
const WEBHOOK = /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/;

// drizzle lists a query's values after "params:" (emails, password hashes), and a value can span lines.
const dropParams = (text: string) => text.replace(/^\s*params:[\s\S]*$/im, "");

// drizzle hides the real reason in `cause`, so follow the chain.
function one(value: unknown): string {
  if (!(value instanceof Error)) return typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
  return `${value.name}: ${dropParams(value.message)}${value.cause ? `\n${one(value.cause)}` : ""}`;
}

export function describe(args: unknown[]): string {
  try {
    return args.filter((a) => a !== undefined).map(one).join(" ");
  } catch {
    return "Unreadable error"; // circular objects
  }
}

export function redact(text: string): string {
  return dropParams(text.replace(/\x1b\[\d+m/g, ""))
    .replace(/https:\/\/\S*\/api\/webhooks\/\S+/gi, "[webhook]")
    .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s/@]+@\S+/gi, "[url]")
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/gi, "$1")
    .replace(/\bBearer\s+\S+/gi, "[token]")
    .replace(/[^\s@"'<>(),=:]+@[^\s@"'<>(),]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/\b(?:[\da-f]{1,4}:){3,7}(?::?[\da-f]{1,4})+\b/gi, "[ip]")
    .replace(/\bscrypt\$\S+/g, "[hash]")
    .replace(/[\w-]{32,}/g, "[secret]")
    .trim()
    .slice(0, MAX_TEXT);
}

// ponytail: a list of known messages; add to it when a serious error arrives without a ping.
const IGNORE = [/\[auth\]\[error\]\s*CredentialsSignin/, /\[auth\]\[details\]/, /^\s*at .+:\d+:\d+/];
const PING = [
  /Error connecting to database|DATABASE_URL is not set|password authentication failed|exceeded the .*quota/i,
  /Resend failed|RESEND_API_KEY/,
  /\[auth\]\[error\]\s*(CallbackRouteError|MissingSecret)/,
];

export function classify(text: string): Severity {
  const plain = text.replace(/\x1b\[\d+m/g, "");
  if (IGNORE.some((r) => r.test(plain))) return "ignore";
  return PING.some((r) => r.test(plain)) ? "ping" : "quiet";
}

export const fingerprint = (source: string, text: string) =>
  `${source}:${redact(text).replace(/[\da-f]{8}-[\da-f-]{27}|\d+/gi, "#").slice(0, 200)}`;

export function buildMessage(alert: Alert, userId?: string) {
  const ping = alert.ping && !!userId;
  return {
    username: alert.source,
    ...(ping && { content: `<@${userId}>` }), // mentions inside embeds don't notify
    allowed_mentions: ping ? { users: [userId] } : { parse: [] },
    embeds: [
      {
        title: redact(alert.title).slice(0, 256),
        description: alert.detail && redact(alert.detail),
        url: alert.url,
        color: COLORS[alert.tone],
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

// True only when Discord accepted it. Never throws, and never logs the webhook URL.
export async function postAlert(alert: Alert): Promise<boolean> {
  const url = process.env.DISCORD_ALERT_WEBHOOK;
  if (!url || !WEBHOOK.test(url)) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildMessage(alert, process.env.DISCORD_ALERT_USER_ID)),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
