/* A fixture's `body_match` against a request's body. */

import { stableStringify } from "#utils/index.ts";

function bodyMatches(bodyMatch: Readonly<Record<string, unknown>>, body: unknown): boolean {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return false;
  }
  return Object.entries(bodyMatch).every(
    ([name, value]) =>
      Object.hasOwn(body, name) &&
      stableStringify(Reflect.get(body, name)) === stableStringify(value),
  );
}

export { bodyMatches };
