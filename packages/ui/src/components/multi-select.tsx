/* MultiSelect: several choices from a list the page holds, such as the books a report covers, on Base UI's select in
 * its multiple mode. The trigger counts what is chosen, "3 of 8 books", or names the one choice, or says "All books";
 * the list opens with "Select all", which chooses every option, and again clears them. The list stays open as options
 * are chosen. Whether it is open is the select's own unless the app holds it, `open` with `onOpenChange`, as Select's
 * is. */

import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { useControlled } from "./field-state.ts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select.tsx";
import type { selectTriggerVariants } from "./select-variants.ts";

/** One option: its value and the words it shows. */
interface MultiSelectOption<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
}

interface MultiSelectProps<TValue extends string> extends VariantProps<
  typeof selectTriggerVariants
> {
  /** The options, in the order the list shows them. */
  readonly options: readonly MultiSelectOption<TValue>[];
  /** The values chosen, in the options' order, when the app controls them. */
  readonly value?: readonly TValue[] | undefined;
  /** The values an uncontrolled select starts with; none unless set. */
  readonly defaultValue?: readonly TValue[] | undefined;
  /** Called with the values chosen, in the options' order, each time one is chosen or cleared. */
  readonly onValueChange?: ((value: readonly TValue[]) => void) | undefined;
  /** What the options are, in the plural, for the count, such as "books"; "items" unless set. */
  readonly noun?: string | undefined;
  /** What the trigger says while none is chosen; "None" unless set. */
  readonly placeholder?: string | undefined;
  /** The trigger's id, which a `FieldLabel`'s `htmlFor` names. */
  readonly id?: string | undefined;
  /** The trigger's name for assistive technology, where no label names it. */
  readonly "aria-label"?: string | undefined;
  /** Whether the select is disabled. */
  readonly disabled?: boolean | undefined;
  /** Whether the list is open, when the app controls it, with `onOpenChange`. */
  readonly open?: boolean | undefined;
  /** Whether the list starts open, when the select keeps it. */
  readonly defaultOpen?: boolean | undefined;
  /** Called with whether the list is open each time it opens or closes. */
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  /** The ids of the elements that describe the trigger, such as its field's description and error. */
  readonly "aria-describedby"?: string | undefined;
  /** Marks the trigger invalid, as its field's validation finds it. */
  readonly "aria-invalid"?: boolean | undefined;
  /** Called when the focus leaves the trigger, as a form marks its field touched. */
  readonly onBlur?: (() => void) | undefined;
  /** Places the select, as with `w-64`; its look is fixed. */
  readonly className?: string | undefined;
}

/** No values: an uncontrolled select's start unless it sets one. */
const none: readonly never[] = [];

/** The value the "Select all" item holds, which no option may. */
const allValue = "\u0000all";

/** The options chosen, in the options' order: a value no option has, such as one an old saved view holds, is not
 * one of them. */
function chosenOptions<TValue extends string>(
  chosen: readonly TValue[],
  options: readonly MultiSelectOption<TValue>[],
): readonly MultiSelectOption<TValue>[] {
  return options.filter((option) => chosen.includes(option.value));
}

/** Whether every option is chosen, by which are, not by how many values are held. */
function allChosen<TValue extends string>(
  chosen: readonly TValue[],
  options: readonly MultiSelectOption<TValue>[],
): boolean {
  return options.length > 0 && chosenOptions(chosen, options).length === options.length;
}

/** What the trigger says of the options chosen. */
function countText<TValue extends string>(
  chosen: readonly TValue[],
  {
    options,
    noun,
    placeholder,
  }: {
    readonly options: readonly MultiSelectOption<TValue>[];
    readonly noun: string;
    readonly placeholder: string;
  },
): string {
  const known = chosenOptions(chosen, options);
  const [only] = known;
  if (only === undefined) {
    return placeholder;
  }
  if (known.length === options.length) {
    return `All ${noun}`;
  }
  if (known.length === 1) {
    return only.label;
  }
  return `${String(known.length)} of ${String(options.length)} ${noun}`;
}

/** The values chosen after the list's change, in the options' order: every option once "Select all" is chosen, none
 * once it is cleared, and otherwise the options chosen. */
function chosenAfter<TValue extends string>(
  next: readonly string[],
  before: readonly TValue[],
  options: readonly MultiSelectOption<TValue>[],
): readonly TValue[] {
  const wasAll = allChosen(before, options);
  const isAll = next.includes(allValue);
  if (isAll && !wasAll) {
    return options.map((option) => option.value);
  }
  if (!isAll && wasAll) {
    return [];
  }
  return options.filter((option) => next.includes(option.value)).map((option) => option.value);
}

/** The values chosen, the app's while it passes them and the select's own otherwise, and a change to them, which the
 * app hears when they differ. */
function useChosen<TValue extends string>({
  value,
  defaultValue,
  onValueChange,
}: Pick<MultiSelectProps<TValue>, "value" | "onValueChange"> & {
  readonly defaultValue: readonly TValue[];
}): readonly [readonly TValue[], (next: readonly TValue[]) => void] {
  return useControlled({
    initial: () => defaultValue,
    onChange: onValueChange,
    same: (left, right) =>
      left.length === right.length && left.every((item, index) => item === right[index]),
    value,
  });
}

/** Whether the list is open, the app's when it holds it, as Base UI's select takes it. */
function openProps(
  open: boolean | undefined,
  onOpenChange: ((open: boolean) => void) | undefined,
): { readonly open?: boolean; readonly onOpenChange?: (open: boolean) => void } {
  return {
    ...(open === undefined ? {} : { open }),
    ...(onOpenChange === undefined
      ? {}
      : {
          onOpenChange: (next: boolean) => {
            onOpenChange(next);
          },
        }),
  };
}

/** The trigger's props: its size, and those the app set, leaving out the rest, which Base UI's trigger does not take as
 * `undefined`. */
function triggerProps({
  id,
  size = "default",
  className,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  onBlur,
}: Pick<
  MultiSelectProps<string>,
  "id" | "size" | "className" | "aria-label" | "aria-describedby" | "aria-invalid" | "onBlur"
>): ComponentProps<typeof SelectTrigger> {
  return {
    ...(id === undefined ? {} : { id }),
    ...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel }),
    ...(className === undefined ? {} : { className }),
    "aria-describedby": describedBy,
    "aria-invalid": invalid,
    onBlur,
    size,
  };
}

/** A select of several options, with "Select all" and a count. Label it with a `FieldLabel` whose `htmlFor` is its
 * `id`, or with `aria-label`.
 *
 * @use For choosing several of a short list the page holds, such as books, desks or currencies. For one choice, use
 * Select; for a search an API answers, EntityPicker with `multiple`; for a hierarchy, TreeSelect.
 * @see Select, EntityPicker, TreeSelect, Field, FieldLabel
 *
 * @controls
 * - combobox "{label}": the trigger, named by its FieldLabel or `aria-label`; it says what is chosen, as "None",
 *   one option's label, "2 of 5 books" or "All books".
 * - option "Select all": first in the list, which chooses every option, or none once all are.
 * - option "{optionLabel}": each option, named by its label.
 *
 * @example
 * ```tsx
 * import { Field, FieldLabel, MultiSelect } from "@basis/ui";
 *
 * const books = [
 *   { label: "Rates", value: "rates" },
 *   { label: "Credit", value: "credit" },
 *   { label: "Agency", value: "agency" },
 * ] as const;
 *
 * <Field>
 *   <FieldLabel htmlFor="books">Books</FieldLabel>
 *   <MultiSelect id="books" options={books} noun="books" defaultValue={["rates", "credit"]} />
 * </Field>;
 * ```
 */
function MultiSelect<TValue extends string>({
  options,
  value,
  defaultValue = none,
  onValueChange,
  noun = "items",
  placeholder = "None",
  disabled = false,
  open,
  defaultOpen = false,
  onOpenChange,
  ...trigger
}: MultiSelectProps<TValue>): ReactElement {
  const [chosen, change] = useChosen({ defaultValue, onValueChange, value });
  const all = allChosen(chosen, options);
  return (
    <Select<string, true>
      multiple
      disabled={disabled}
      defaultOpen={defaultOpen}
      {...openProps(open, onOpenChange)}
      value={all ? [allValue, ...chosen] : [...chosen]}
      onValueChange={(next) => {
        change(chosenAfter(next, chosen, options));
      }}
    >
      <SelectTrigger {...triggerProps(trigger)}>
        <SelectValue>{() => countText(chosen, { noun, options, placeholder })}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={allValue}>Select all</SelectItem>
        <SelectSeparator />
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export { MultiSelect };
export type { MultiSelectOption, MultiSelectProps };
