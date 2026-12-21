/* A fixture's `body_match` against a request's body. */

/** A value as JSON with its objects' keys in order, so that two alike read alike. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item !== null && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).toSorted(([one], [other]) => (one < other ? -1 : 1)),
        )
      : item,
  );
}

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
