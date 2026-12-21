/* Which of several cookies of the preferences' name a page reads: a browser lists cookies of one path oldest first
 * (RFC 6265, 5.4), so an app that names no shared domain marks the cookie it keeps for itself, and reads it first. */

import { expect, test } from "vite-plus/test";

import {
  defaultPreferences,
  parsePreferences,
  preferencesCookie,
  serializePreferences,
} from "#index.ts";

/* A browser keeps a cookie for a year, so it may hold the app's own with a theme's name before the mark. */
test.each(["light.comfortable.reduced.host", "light.comfortable.reduced.desk.host"])(
  "prefers the cookie the app keeps for itself, %s, whichever the browser lists first",
  (own) => {
    const expected = { density: "comfortable", mode: "light", motion: "reduced" };
    for (const shared of ["dark.compact.full", "dark.compact.full.ink"]) {
      const values = [own, shared].map((value) => `${preferencesCookie}=${value}`);
      expect(parsePreferences(values.join("; "))).toStrictEqual(expected);
      expect(parsePreferences(values.toReversed().join("; "))).toStrictEqual(expected);
    }
  },
);

test("marks the cookie the app keeps for itself, and not the shared one", () => {
  expect(serializePreferences(defaultPreferences)).toContain(
    `${preferencesCookie}=system.compact.full.host;`,
  );
  expect(serializePreferences(defaultPreferences, { domain: "apps.example.com" })).toContain(
    `${preferencesCookie}=system.compact.full;`,
  );
});

test("ignores a stored theme's name, whichever it is", () => {
  for (const theme of ["default", "desk", "high-contrast", "editorial", "ink", "garbled!"]) {
    expect(
      parsePreferences(`${preferencesCookie}=dark.comfortable.reduced.${theme}`),
    ).toStrictEqual({ density: "comfortable", mode: "dark", motion: "reduced" });
  }
});
