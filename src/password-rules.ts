// The one place that says what a password may be. No imports, so forms and routes both use it.
export const MIN_PASSWORD_LENGTH = 12;
// Hashing cost grows with length, so there is a ceiling too.
export const MAX_PASSWORD_LENGTH = 128;

// What's wrong with a new password, or null if it's fine.
export function passwordProblem(password: string): string | null {
  const ok = password.length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH;
  return ok ? null : `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.`;
}
