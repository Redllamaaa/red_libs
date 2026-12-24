import { SITE_URLS } from "./sites";
import { emailDate, emailParagraph as p, sendBrandedEmail } from "./branded-email";

interface SendInviteEmailProps {
  email: string;
  role: string;
  token: string;
  expiresAt: Date;
}

export function sendInviteEmail({
  email,
  role,
  token,
  expiresAt,
}: SendInviteEmailProps) {
  return sendBrandedEmail({
    to: email,
    subject: "You have been invited to Redllamaaa.uk",
    heading: "You have been invited to Redllamaaa.uk",
    intro:
      p(`You have been invited as a <strong>${role}</strong>.`) +
      p("Click the button below to accept your invitation."),
    buttonHref: `${SITE_URLS.home}/invite/${token}`,
    buttonLabel: "Accept Invite",
    outro:
      p(
        `This invitation expires on <strong>${emailDate(expiresAt)}</strong>.`,
        ";margin-top:3rem",
      ) + p("If you did not expect this email, you can ignore it."),
    errorMessage: "Failed to send invite email",
  });
}
