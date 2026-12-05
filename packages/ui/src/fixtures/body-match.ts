/* A fixture's `body_match` against a request's body, as fixture mode answers (handlers.ts) and the fixture check holds
 * a fixture's own `request.body` to it (src/preset/fixture-body-match.ts). */

import { deepEqual } from "#utils/equal.ts";

/** Whether a request's `body` meets a fixture's `body_match`: a JSON object holding each of its keys with an equal
 * value. */
function bodyMatches(bodyMatch: Readonly<Record<string, unknown>>, body: unknown): boolean {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return false;
  }
  return Object.entries(bodyMatch).every(
    ([name, value]) => Object.hasOwn(body, name) && deepEqual(Reflect.get(body, name), value),
  );
}

export { bodyMatches };
