// Opt-in notices; users toggle them on redllamaaa.uk/settings.
import { emailDate, emailParagraph as p, sendBrandedEmail } from "./branded-email";
import { SITE_URLS } from "./sites";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function sendPasswordChangedEmail(email: string) {
  return sendBrandedEmail({
    to: email,
    subject: "Your Redllamaaa.uk password was changed",
    heading: "Your password was changed",
    intro:
      p("The password for your Redllamaaa.uk account was just changed, and every session was signed out.") +
      p("If this wasn't you, reset your password now."),
    buttonHref: `${SITE_URLS.home}/forgot-password`,
    buttonLabel: "Reset Password",
    outro: p("You can turn these emails off in your settings.", ";margin-top:3rem"),
    errorMessage: "Failed to send password changed email",
  });
}

export function sendInviteClaimedEmail(to: string, newUserEmail: string) {
  return sendBrandedEmail({
    to,
    subject: "Someone joined Redllamaaa.uk from your invite",
    heading: "Your invite was claimed",
    intro: p(`<strong>${escapeHtml(newUserEmail)}</strong> created an account from your invite.`),
    buttonHref: `${SITE_URLS.dashboard}/management/users`,
    buttonLabel: "Manage Users",
    outro: p("You can turn these emails off in your settings.", ";margin-top:3rem"),
    errorMessage: "Failed to send invite claimed email",
  });
}

// Not opt-in: an email change affects account recovery, so both addresses are told.
export function sendEmailChangeVerifyEmail(newEmail: string, token: string, expiresAt: Date) {
  return sendBrandedEmail({
    to: newEmail,
    subject: "Confirm your new Redllamaaa.uk email",
    heading: "Confirm your new email address",
    intro:
      p("Someone asked to use this address for a Redllamaaa.uk account.") +
      p("Click the button below to confirm. You'll be signed out everywhere and sign in with this address afterwards."),
    buttonHref: `${SITE_URLS.home}/verify-email?token=${token}`,
    buttonLabel: "Confirm Email",
    outro: p(
      `This link expires on <strong>${emailDate(expiresAt)}</strong>. If this wasn't you, ignore this email.`,
      ";margin-top:3rem",
    ),
    errorMessage: "Failed to send email change confirmation",
  });
}

export function sendEmailChangedEmail(oldEmail: string, newEmail: string) {
  return sendBrandedEmail({
    to: oldEmail,
    subject: "Your Redllamaaa.uk email was changed",
    heading: "Your email address was changed",
    intro:
      p(`The email for your Redllamaaa.uk account was changed to <strong>${escapeHtml(newEmail)}</strong>, and every session was signed out.`) +
      p("If this wasn't you, contact me straight away. A password reset won't work from this address, because the account now uses the new one."),
    buttonHref: "mailto:contact@redllamaaa.uk?subject=My%20email%20was%20changed",
    buttonLabel: "Report This Change",
    outro: p("Sign in with the new address from now on.", ";margin-top:3rem"),
    errorMessage: "Failed to send email changed notice",
  });
}
