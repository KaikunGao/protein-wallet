// Small browser-only helpers shared by the pages. No data logic here.

/** Back to the top of the page: the window on phones, the framed column on wide screens. */
export function scrollAppTop(): void {
  if (typeof window === "undefined") return;
  document.getElementById("app-scroll")?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
}

/** A short tap on devices that have a vibration motor; silently nothing elsewhere. */
export function haptic(ms = 8): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(ms);
  } catch {
    /* not allowed before a user gesture, or blocked by the browser */
  }
}
