/* SearchInput: a search box, an InputGroup with the search icon, a button that clears it, and a key that focuses it
 * through the shortcut registry (shortcuts-context.ts), so the `?` overlay lists the key too. */

import { mergeProps } from "@base-ui/react/merge-props";
import { SearchIcon, XIcon } from "lucide-react";
import { use, useRef } from "react";
import type { ComponentProps, ReactElement } from "react";

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "./input-group.tsx";
import { Kbd } from "./kbd.tsx";
import { ShortcutContext, keyLabels, useShortcut } from "./shortcuts-context.ts";

interface SearchInputProps extends Omit<
  ComponentProps<"input">,
  "defaultValue" | "onChange" | "size" | "type" | "value"
> {
  /** What the box searches, such as "Search trades": its name, and what the `?` overlay says its key does. */
  readonly "aria-label": string;
  /** The text in the box. */
  readonly value: string;
  /** Called with the text as the user types, and with "" when they clear it. */
  readonly onValueChange: (value: string) => void;
  /** The key that focuses the box and selects its text, by `useShortcut`'s grammar: `/` by default. `null` is for a
   * page's second box, since a key goes to one. */
  readonly focusKey?: string | null | undefined;
  /** The box's height: the default, or `sm` for a dense row. */
  readonly size?: "default" | "sm" | undefined;
}

/** Declares the key that focuses the box, and shows it while `shown`, where the app has shortcuts at all. */
function FocusKey({
  keys,
  name,
  onPress,
  shown,
}: {
  readonly keys: string;
  readonly name: string;
  readonly onPress: () => void;
  readonly shown: boolean;
}): ReactElement | null {
  useShortcut(keys, name, onPress);
  const listened = use(ShortcutContext) !== null;
  return shown && listened ? <Kbd aria-hidden="true">{keyLabels(keys).join(" ")}</Kbd> : null;
}

/** A search box: `/` focuses it from anywhere on the page, and its button or Escape clears it. The page holds the text;
 * to search only once the user stops typing, pass it on after a pause. `className` places the box.
 *
 * @use For filtering a list or a table on the page, or for a query the API answers. To pick one value from a list, use
 * Combobox; to run a command or go to a page, CommandPalette.
 * @see InputGroup, FilterChip, useShortcut, Combobox
 *
 * @example
 * ```tsx
 * import { SearchInput } from "@basis/ui";
 *
 * // const [query, setQuery] = useState("");
 * <SearchInput
 *   aria-label="Search trades"
 *   placeholder="CUSIP, desk or trader"
 *   value={query}
 *   onValueChange={setQuery}
 * />;
 * ```
 */
function SearchInput({
  className,
  focusKey = "/",
  onValueChange,
  size,
  value,
  ...props
}: SearchInputProps): ReactElement {
  const group = useRef<HTMLDivElement>(null);
  const input = (): HTMLInputElement | null => group.current?.querySelector("input") ?? null;
  const clearable = value !== "" && props.disabled !== true && props.readOnly !== true;
  return (
    <InputGroup ref={group} data-slot="search-input" size={size} className={className}>
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        {...mergeProps<"input">(
          {
            onChange: (event) => {
              onValueChange(event.target.value);
            },
            onKeyDown: (event) => {
              // With nothing to clear, Escape is left to the page, as to the dialog the box is in.
              if (event.key === "Escape" && clearable && !event.defaultPrevented) {
                event.preventDefault();
                event.stopPropagation();
                onValueChange("");
              }
            },
          },
          props,
        )}
        type="search"
        autoComplete="off"
        spellCheck={false}
        value={value}
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      <InputGroupAddon align="inline-end">
        {focusKey === null ? null : (
          <FocusKey
            keys={focusKey}
            name={props["aria-label"]}
            onPress={() => {
              input()?.focus();
              input()?.select();
            }}
            shown={value === ""}
          />
        )}
        {clearable ? (
          <InputGroupButton
            size="icon-xs"
            aria-label="Clear the search"
            onClick={() => {
              onValueChange("");
              input()?.focus();
            }}
          >
            <XIcon />
          </InputGroupButton>
        ) : null}
      </InputGroupAddon>
    </InputGroup>
  );
}

export { SearchInput };
export type { SearchInputProps };
