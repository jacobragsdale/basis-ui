/* The grid toolbar's search box. It sends a search once typing pauses, or at once on Enter, on leaving the box or on
 * clearing it, as `useSearchDraft` says; Escape clears it. */

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  SearchIcon,
  XIcon,
} from "@basis/ui";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import { useSearchDraft } from "./search-draft.ts";

interface SearchBoxProps {
  /** The layout's search. */
  readonly text: string;
  /** What the search looks in, said on hover. */
  readonly hint: string;
  /** Sends a new search, once typing pauses. The newest render's callback is called. */
  readonly onChange: (text: string) => void;
  /** The box's input, which Ctrl+F in the grid focuses. */
  readonly inputRef: Ref<HTMLInputElement>;
}

/** A search of the grid's text columns. */
function SearchBox({ text, hint, onChange, inputRef }: SearchBoxProps): ReactNode {
  const { draft, send, type } = useSearchDraft(text, onChange);
  const keyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      send();
    } else if (event.key === "Escape" && draft !== "") {
      // The Escape is spent clearing the search, so a maximized grid stays maximized.
      event.preventDefault();
      event.stopPropagation();
      type("");
    }
  };
  return (
    <InputGroup className="w-60 min-w-36 shrink">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        type="search"
        placeholder="Search…"
        aria-label="Search the grid"
        title={hint}
        value={draft}
        onChange={(event) => {
          type(event.currentTarget.value);
        }}
        onKeyDown={keyDown}
        onBlur={send}
      />
      {draft === "" ? null : (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Clear the search"
            onClick={() => {
              type("");
            }}
          >
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}

export { SearchBox };
