import { emailDate, emailParagraph as p, sendBrandedEmail } from "./branded-email";
import { SITE_URLS } from "./sites";

interface SendPasswordResetEmailProps {
  email: string;
  token: string;
  expiresAt: Date;
}

export function sendPasswordResetEmail({
  email,
  token,
  expiresAt,
}: SendPasswordResetEmailProps) {
  return sendBrandedEmail({
    to: email,
    subject: "Reset your Redllamaaa.uk password",
    heading: "Reset your Redllamaaa.uk password",
    intro:
      p("We received a request to reset the password for your account.") +
      p("Click the button below to choose a new password."),
    buttonHref: `${SITE_URLS.home}/reset-password?token=${token}`,
    buttonLabel: "Reset Password",
    outro:
      p(
        `This link expires on <strong>${emailDate(expiresAt)}</strong>.`,
        ";margin-top:3rem",
      ) +
      p(
        "If you did not request a password reset, you can safely ignore this email - your password will not be changed.",
      ),
    errorMessage: "Failed to send password reset email",
  });
}
