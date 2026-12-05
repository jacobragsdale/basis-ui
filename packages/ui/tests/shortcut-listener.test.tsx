// @vitest-environment happy-dom
/* The one key listener does little for a key no shortcut takes, as most of a user's typing is: each shortcut's keys
 * are read once rather than at every press, and the document is searched for an open dialog only when a shortcut
 * matches. */

import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { ShortcutProvider, useShortcut } from "#index.ts";

const counted = vi.hoisted(() => ({ parsed: 0 }));

vi.mock(import("#components/shortcut-keys.ts"), async (importOriginal) => {
  const original = await importOriginal();
  const parseKeys: typeof original.parseKeys = (keys) => {
    counted.parsed += 1;
    return original.parseKeys(keys);
  };
  return { ...original, parseKeys };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ran: string[] = [];

/** Declares two shortcuts, which record that they ran. */
function Page(): ReactElement {
  useShortcut("mod+shift+l", "Lock the blotter", () => {
    ran.push("lock");
  });
  useShortcut("mod+shift+j", "Jump to a trade", () => {
    ran.push("jump");
  });
  return <p>Blotter</p>;
}

describe("the key listener", () => {
  test("reads each shortcut's keys once, and looks for a dialog only when a key matches", () => {
    render(
      <ShortcutProvider>
        <Page />
      </ShortcutProvider>,
    );
    const parsedOnRender = counted.parsed;
    const searched = vi.spyOn(document, "querySelectorAll");
    for (const key of "the quick brown fox") {
      fireEvent.keyDown(document.body, { key });
    }
    expect(searched).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { ctrlKey: true, key: "L", shiftKey: true });
    expect(ran).toStrictEqual(["lock"]);
    expect(searched).toHaveBeenCalledOnce();
    expect(counted.parsed).toBe(parsedOnRender);
  });
});
