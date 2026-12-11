// Speaks `message` to screen readers via the #live-status region in the app layout.
export function announce(message: string) {
  const el = document.getElementById("live-status");
  if (el) el.textContent = message;
}
