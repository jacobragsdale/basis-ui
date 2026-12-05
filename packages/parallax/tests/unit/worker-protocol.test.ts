import { describe, expect, test } from "vite-plus/test";

import { parseToWorker } from "#engine/messages.ts";
import { movable } from "#engine/running.ts";

describe(parseToWorker, () => {
  test.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
    "refuses a kind an object inherits: %s",
    (kind) => {
      expect(parseToWorker({ bytes: new Uint8Array(1), id: 1, kind })).toBeNull();
    },
  );
});

describe(movable, () => {
  test("moves an encoded message's buffer, which it is the whole of", () => {
    const bytes = Uint8Array.of(1, 2, 3);
    expect(movable(bytes)).toStrictEqual([bytes.buffer]);
  });

  test("copies a message that is part of a larger buffer, whose rest may still be used", () => {
    const buffer = new ArrayBuffer(8);
    expect(movable(new Uint8Array(buffer, 2, 3))).toStrictEqual([]);
    expect(movable(new Uint8Array(buffer, 0, 3))).toStrictEqual([]);
  });
});
