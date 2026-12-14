/* Typed object helpers (keys, entries, fromEntries, pick, omit, mapValues). */

type Entry<TObject> = [key: keyof TObject & string, value: TObject[keyof TObject & string]];

function recordFrom<TKey extends PropertyKey, TValue>(
  pairs: Iterable<readonly [TKey, TValue]>,
): Record<PropertyKey, TValue> {
  const out: Record<PropertyKey, TValue> = {};
  for (const [key, value] of pairs) {
    Object.defineProperty(out, key, {
      configurable: true,
      enumerable: true,
      value,
      writable: true,
    });
  }
  return out;
}

function keys<TObject extends object>(value: TObject): (keyof TObject & string)[] {
  const found: (keyof TObject & string)[] = [];
  for (const key in value) {
    if (Object.hasOwn(value, key)) {
      found.push(key);
    }
  }
  return found;
}

function entries<TObject extends object>(value: TObject): Entry<TObject>[] {
  return keys(value).map((key) => [key, value[key]]);
}

function fromEntries<TKey extends PropertyKey, TValue>(
  pairs: Iterable<readonly [TKey, TValue]>,
): Partial<Record<TKey, TValue>> {
  return recordFrom(pairs);
}

function pick<TObject extends object, TKey extends keyof TObject>(
  value: TObject,
  picked: readonly TKey[],
): Pick<TObject, TKey> {
  const out: Partial<Pick<TObject, TKey>> = {};
  for (const key of picked) {
    if (Object.hasOwn(value, key)) {
      out[key] = value[key];
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every present picked key has been copied with its exact type.
  return out as Pick<TObject, TKey>;
}

function omit<TObject extends object, TKey extends keyof TObject>(
  value: TObject,
  omitted: readonly TKey[],
): Omit<TObject, TKey> {
  const dropped = new Set<PropertyKey>(omitted);
  const out: Record<string, unknown> = {};
  for (const [key, entryValue] of entries(value)) {
    if (!dropped.has(key)) {
      out[key] = entryValue;
    }
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every non-omitted own key has been copied with its exact type.
  return out as Omit<TObject, TKey>;
}

function mapValues<TObject extends object, TValue>(
  value: TObject,
  getNewValue: (
    current: TObject[keyof TObject & string],
    key: keyof TObject & string,
    object: TObject,
  ) => TValue,
): Record<keyof TObject & string, TValue> {
  return recordFrom(
    entries(value).map(([key, current]) => [key, getNewValue(current, key, value)]),
  );
}

export { entries, fromEntries, keys, mapValues, omit, pick };
export type { Entry };
