/* The search box's text while the user types. Each search the layout records runs in the engine and repaints the grid,
 * so the box holds what is typed and sends it once typing pauses for `searchPause`; Enter, a clear, leaving the box and
 * the box going away send it at once, so no keystroke is lost. A search the layout gets from elsewhere, such as a
 * saved view, replaces what is shown and drops what was not yet sent. */

import { useEffect, useRef, useState } from "react";

import { useLatest } from "#react/latest.ts";

/** How long typing must pause before the search goes out, in milliseconds. */
const searchPause = 150;

/** What the box has typed and not yet sent, and the search it last sent or was given. */
interface Pending {
  timer: ReturnType<typeof setTimeout> | undefined;
  text: string | null;
  sent: string;
}

interface SearchDraft {
  /** The text the box shows. */
  readonly draft: string;
  /** Takes the text as typed: it goes out after the pause, or at once when it is empty. */
  readonly type: (text: string) => void;
  /** Sends what was typed and not yet sent, at once. */
  readonly send: () => void;
}

/** Sends what `pending` holds, if anything, unless it is the search last sent. */
function flush(pending: Pending, onSearch: (text: string) => void): void {
  clearTimeout(pending.timer);
  pending.timer = undefined;
  const { text } = pending;
  pending.text = null;
  if (text !== null && text !== pending.sent) {
    pending.sent = text;
    onSearch(text);
  }
}

/** The search box's text, given the layout's `search`, sending a new search through `onSearch`. */
function useSearchDraft(search: string, onSearch: (text: string) => void): SearchDraft {
  const [draft, setDraft] = useState(search);
  // The newest render's callback, whose layout is the newest, though the pause began a render or more before it.
  const onSearchRef = useLatest(onSearch);
  const pendingRef = useRef<Pending>({ sent: search, text: null, timer: undefined });

  useEffect(() => {
    const pending = pendingRef.current;
    // The search the box sent, coming back in the layout, is no news; any other came from elsewhere.
    if (search !== pending.sent) {
      clearTimeout(pending.timer);
      pendingRef.current = { sent: search, text: null, timer: undefined };
      setDraft(search);
    }
  }, [search]);

  // What was typed goes out when the box goes away, as when the grid's toolbar closes.
  useEffect(
    () => (): void => {
      flush(pendingRef.current, onSearchRef.current);
    },
    [onSearchRef],
  );

  const send = (): void => {
    flush(pendingRef.current, onSearchRef.current);
  };
  const type = (text: string): void => {
    setDraft(text);
    const pending = pendingRef.current;
    pending.text = text;
    clearTimeout(pending.timer);
    if (text === "") {
      send();
    } else {
      pending.timer = setTimeout(send, searchPause);
    }
  };
  return { draft, send, type };
}

export { searchPause, useSearchDraft };
export type { SearchDraft };
