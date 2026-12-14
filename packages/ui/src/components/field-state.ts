/* Shared controlled-value and aria-describedby helpers for input components. */

import { useState } from "react";

interface Controlled<TValue> {
  readonly value: TValue | undefined;
  readonly initial: () => TValue;
  readonly onChange: ((next: TValue) => void) | undefined;
  readonly same: (left: TValue, right: TValue) => boolean;
}

function useControlled<TValue>({
  value,
  initial,
  onChange,
  same,
}: Controlled<TValue>): readonly [TValue, (next: TValue) => void] {
  const [own, setOwn] = useState(initial);
  const current = value !== undefined ? value : own;
  const change = (next: TValue): void => {
    if (value === undefined) {
      setOwn(next);
    }
    if (!same(next, current)) {
      onChange?.(next);
    }
  };
  return [current, change];
}

function idList(...ids: readonly (string | undefined)[]): string {
  return ids.filter((name) => name !== undefined && name !== "").join(" ");
}

export { idList, useControlled };
