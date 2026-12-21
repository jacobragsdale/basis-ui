/* Following the preferences cookie as other apps change it: through the cookie store's change event, for the
 * preferences cookie alone, and on focus or on being shown again where there is no cookie store. */

import { preferencesCookie } from "./preferences-cookie.ts";

/** Whether a list of the cookie store's cookies names the preferences cookie. */
function namesPreferences(cookies: unknown): boolean {
  return (
    Array.isArray(cookies) &&
    cookies.some(
      (cookie: unknown) =>
        typeof cookie === "object" &&
        cookie !== null &&
        Reflect.get(cookie, "name") === preferencesCookie,
    )
  );
}

/** Whether a change the cookie store announces touches the preferences cookie, rather than one of the many others an
 * app's page is sent, such as a sign-in's; one that lists no cookies is taken to. */
function touchesPreferences(event: Event): boolean {
  const changed: unknown = Reflect.get(event, "changed");
  const deleted: unknown = Reflect.get(event, "deleted");
  if (!Array.isArray(changed) && !Array.isArray(deleted)) {
    return true;
  }
  return namesPreferences(changed) || namesPreferences(deleted);
}

/* No event tells a page that another app, on another origin, changed a cookie they share: `storage` and
 * `BroadcastChannel` reach only the same origin. The cookie store's change event does, in Chromium, for every cookie the
 * page would be sent, a sibling subdomain's on the parent domain included, and it reaches a window left open in view,
 * which gets no other event. But the cookie store exists only on a secure page, so a page served over plain HTTP, or in
 * a browser without one, reads the cookie again whenever the user comes back to it, on focus or on being shown. Returns
 * a function that stops following it. */
function followCookie(apply: () => void): () => void {
  const store = (globalThis as { cookieStore?: EventTarget }).cookieStore;
  const shownAgain = (): void => {
    if (document.visibilityState === "visible") {
      apply();
    }
  };
  const cookieChanged = (event: Event): void => {
    if (touchesPreferences(event)) {
      apply();
    }
  };
  store?.addEventListener("change", cookieChanged);
  globalThis.addEventListener("focus", apply);
  document.addEventListener("visibilitychange", shownAgain);
  return () => {
    store?.removeEventListener("change", cookieChanged);
    globalThis.removeEventListener("focus", apply);
    document.removeEventListener("visibilitychange", shownAgain);
  };
}

export { followCookie };
