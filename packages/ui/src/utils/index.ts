/* `@basis/ui/utils`: an object's own keys and a map over its values, typed by the object. */

/** The object's own enumerable keys, typed as its keys, where `Object.keys` gives strings. */
function keys<TObject extends object>(value: TObject): (keyof TObject & string)[] {
  const found: (keyof TObject & string)[] = [];
  for (const key in value) {
    if (Object.hasOwn(value, key)) {
      found.push(key);
    }
  }
  return found;
}

/** An object with the same keys, each value replaced by what `getNewValue` returns for it. */
function mapValues<TObject extends object, TValue>(
  value: TObject,
  getNewValue: (
    current: TObject[keyof TObject & string],
    key: keyof TObject & string,
    object: TObject,
  ) => TValue,
): Record<keyof TObject & string, TValue> {
  const out: Partial<Record<keyof TObject & string, TValue>> = {};
  for (const key of keys(value)) {
    // Defined rather than assigned, so that a key named __proto__ is a key like any other.
    Object.defineProperty(out, key, {
      configurable: true,
      enumerable: true,
      value: getNewValue(value[key], key, value),
      writable: true,
    });
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the loop above has set every key.
  return out as Record<keyof TObject & string, TValue>;
}

export { keys, mapValues };
