// Fails closed: any network/parse error counts as a failed challenge.
export async function verifyTurnstileToken(
  captchaToken: string,
  remoteIp?: string | null,
): Promise<boolean> {
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: captchaToken,
          ...(remoteIp ? { remoteip: remoteIp } : {}),
        }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return false;

    const data = (await res.json()) as { success: boolean; hostname?: string };
    if (!data.success) return false;

    // Reject tokens minted for another site (test keys report example.com in dev).
    if (process.env.NODE_ENV === "production") {
      const h = data.hostname ?? "";
      return h === "redllamaaa.uk" || h.endsWith(".redllamaaa.uk");
    }
    return true;
  } catch {
    return false;
  }
}
