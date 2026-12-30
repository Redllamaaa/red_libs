import { Resend } from "resend";

interface BrandedEmail {
  to: string;
  subject: string;
  /** <h1> contents; HTML. */
  heading: string;
  /** Paragraphs shown above the button; HTML. */
  intro: string;
  buttonHref: string;
  buttonLabel: string;
  /** Paragraphs shown below the button; HTML. */
  outro: string;
}

// A Worker/serverless request is short-lived, so no client singleton.
function getResend() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Missing RESEND_API_KEY environment variable");
  return new Resend(apiKey);
}

// Emails go out before we know the reader's settings, so they always use UK dates and time.
export const emailDate = (date: Date) =>
  `${date.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/London" })} (UK time)`;

// Our own paragraphs as plain text: tags out, escaped characters (&#38;) back in.
const toText = (html: string) =>
  html
    .replaceAll("</p>", "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();

const p = "font-size:14px;line-height:24px";

// Shared black/white shell for every transactional email.
export async function sendBrandedEmail(e: BrandedEmail) {
  const { data, error } = await getResend().emails.send({
    from: process.env.MAIL_NOREPLY ?? "Redllamaaa <noreply@redllamaaa.uk>",
    to: e.to,
    subject: e.subject,
    text: `${[toText(e.heading), toText(e.intro), `${e.buttonLabel}:\n${e.buttonHref}`, toText(e.outro)].join("\n\n")}\n`,
    html: `<!DOCTYPE html>
<html lang="en" dir="ltr">
  <head><meta charset="UTF-8" /><title>${e.subject}</title></head>
  <body style="font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;margin:0;display:flex;justify-content:center;height:100%;background-color:#000;padding-top:4rem">
    <table align="center" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:37.5em;margin:auto">
      <tbody><tr><td>
        <table width="100%" border="0" cellpadding="0" cellspacing="0" style="background:#fff;padding:2rem 4rem;font-size:1.125rem;line-height:1.75rem">
          <tbody><tr><td>
            <h1 style="font-size:1.5rem;line-height:2rem">${e.heading}</h1>
            ${e.intro}
            <table style="width:100%;margin-top:3rem">
              <tbody><tr><td align="center">
                <a href="${e.buttonHref}" target="_blank" style="color:#fff;text-decoration:none;border-radius:9999px;background:#000;padding:1rem 2rem;font-weight:500;display:inline-block">${e.buttonLabel}</a>
              </td></tr></tbody>
            </table>
            <div style="margin-top:3rem">${e.outro}</div>
          </td></tr></tbody>
        </table>
      </td></tr></tbody>
    </table>
  </body>
</html>`,
  });

  if (error) {
    console.error("Resend failed:", error);
    throw new Error(`Failed to send email: ${e.subject}`);
  }

  return data;
}

export const emailParagraph = (html: string) => `<p style="${p}">${html}</p>`;
