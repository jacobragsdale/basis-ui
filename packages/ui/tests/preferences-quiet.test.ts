/* The preferences touch the page only when there is something to change: applied again unchanged, as on every focus
 * of the window, they leave the root element alone, and the cookie store's change of another cookie, such as a
 * sign-in's, does not read the cookies again. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { applyPreferences, followPreferences, preferencesCookie } from "#index.ts";
import type { Preferences } from "#index.ts";

import { fakeRoot } from "./preferences-fakes.ts";

const dark: Preferences = {
  density: "comfortable",
  mode: "dark",
  motion: "full",
  theme: "default",
};

/** The cookie store's change event for the cookie `name`, as Chromium fires it. */
function change(name: string): Event {
  return Object.assign(new Event("change"), { changed: [{ name, value: "x" }], deleted: [] });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("preferences applied again", () => {
  test("leave the root element alone when nothing changed", () => {
    const root = fakeRoot();
    const toggled = vi.spyOn(root.classList, "toggle");
    applyPreferences(root, dark, false);
    applyPreferences(root, dark, false);
    expect(toggled).toHaveBeenCalledOnce();
    applyPreferences(root, { ...dark, density: "compact" }, false);
    expect(toggled).toHaveBeenCalledTimes(2);
  });
});

describe("the cookie store's change event", () => {
  test("reads the cookies again only for a change to the preferences cookie", () => {
    const store = new EventTarget();
    const reads = { count: 0 };
    vi.stubGlobal("document", {
      addEventListener: (): void => {
        // The page's visibility is not under test.
      },
      get cookie(): string {
        reads.count += 1;
        return "";
      },
      documentElement: fakeRoot(),
      removeEventListener: (): void => {
        // As above.
      },
      visibilityState: "visible",
    });
    vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
    vi.stubGlobal("location", { hostname: "positions.apps.example.com" });
    vi.stubGlobal("cookieStore", store);
    const window = new EventTarget();
    vi.stubGlobal("addEventListener", window.addEventListener.bind(window));
    vi.stubGlobal("removeEventListener", window.removeEventListener.bind(window));
    const stop = followPreferences();
    const before = reads.count;
    store.dispatchEvent(change("session"));
    expect(reads.count).toBe(before);
    store.dispatchEvent(change(preferencesCookie));
    expect(reads.count).toBeGreaterThan(before);
    stop();
  });
});
