/* Telling plain data equal without writing it as JSON: a layout, a chart's colours or its sizes, which a render builds
 * afresh with the same values. A value is kept while the next is equal, so what depends on it by identity, a memo or
 * an effect, does not run again. */

import { useState } from "react";

/** Whether two values of plain data are equal: the same primitive, or arrays or objects of equal own values, as their
 * JSON would be, except that `undefined` differs from a missing key, which no layout or colours hold. */
function sameValue(one: unknown, other: unknown): boolean {
  if (Object.is(one, other)) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null) {
    return false;
  }
  const keys = Object.keys(one);
  return (
    Array.isArray(one) === Array.isArray(other) &&
    keys.length === Object.keys(other).length &&
    keys.every(
      (key) =>
        Object.hasOwn(other, key) && sameValue(Reflect.get(one, key), Reflect.get(other, key)),
    )
  );
}

/** `value`, or the equal value an earlier render gave, so that its identity changes only when it does. */
function useSameValue<TValue>(value: TValue): TValue {
  const [held, setHeld] = useState(value);
  if (held === value || sameValue(held, value)) {
    return held;
  }
  // A new value: held from now on, as React keeps what a render sets while it renders.
  setHeld(value);
  return value;
}

export { sameValue, useSameValue };
