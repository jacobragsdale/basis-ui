/* An app's declared defaults, `data-default-preferences` on the page's root, which a first visit starts in: the head
 * script, run as preferences.test.ts runs it, agrees with `parsePreferences` given them, and a stored choice wins. */

import { runInNewContext } from "node:vm";

import { describe, expect, test } from "vite-plus/test";

import {
  applyPreferences,
  declaredDefaults,
  defaultPreferences,
  defaultPreferencesAttribute,
  headScript,
  parsePreferences,
  preferencesCookie,
} from "#index.ts";

import { fakeRoot, state } from "./preferences-fakes.ts";
import type { FakeRoot } from "./preferences-fakes.ts";

/** The globals the head script reads: the page's cookie and root element, and the operating system's mode. */
function page(cookie: string, root: FakeRoot, systemDark: boolean): object {
  return {
    document: { cookie, documentElement: root },
    matchMedia: (): { readonly matches: boolean } => ({ matches: systemDark }),
  };
}

describe("an app's declared defaults", () => {
  /* An app's declared defaults, `data-default-preferences` on the root, with and without a cookie: the cookie's
   * parts win where it holds them, the declared ones fill the rest, and the library's anything neither names. */
  const declared = [
    "dark.comfortable.full.ink",
    "dark.comfortable.full.desk",
    "dark",
    "light.comfortable",
    "sepia.huge",
    ".comfortable..desk",
  ];
  const declaredCookies = [
    "",
    `${preferencesCookie}=light.compact.full.ink`,
    `${preferencesCookie}=system`,
  ];
  const declaredCases = declared.flatMap((defaults) =>
    declaredCookies.flatMap((cookie) =>
      [true, false].map((systemDark) => [defaults, cookie, systemDark] as const),
    ),
  );

  test.each(declaredCases)(
    "the head script agrees for the declared defaults %j, the cookies %j and a dark system: %s",
    (defaults, cookie, systemDark) => {
      const expected = fakeRoot();
      applyPreferences(expected, parsePreferences(cookie, declaredDefaults(defaults)), systemDark);
      const actual = fakeRoot({ [defaultPreferencesAttribute]: defaults });
      runInNewContext(headScript, page(cookie, actual, systemDark));
      expect(state(actual)).toEqual(state(expected));
    },
  );

  test("a first visit starts in them, a part left out being the library's", () => {
    expect(declaredDefaults("dark.comfortable.full.ink")).toStrictEqual({
      density: "comfortable",
      mode: "dark",
      motion: "full",
      theme: "ink",
    });
    // A theme no longer shipped, such as desk, which an app's index.html may still name, reads as the library's.
    expect(declaredDefaults("dark.comfortable.full.desk")).toStrictEqual({
      ...defaultPreferences,
      density: "comfortable",
      mode: "dark",
    });
    expect(declaredDefaults("dark")).toStrictEqual({ ...defaultPreferences, mode: "dark" });
    expect(declaredDefaults(null)).toStrictEqual(defaultPreferences);
    expect(
      parsePreferences(`${preferencesCookie}=light`, declaredDefaults("dark.comfortable")),
    ).toStrictEqual({
      ...defaultPreferences,
      density: "comfortable",
      mode: "light",
    });
  });
});
