/* One filter's control in the filter bar, by its kind, each labelled by the filter's label: a search box for text, a
 * Select for a choice with "Any" for none, a multiple Combobox with chips for several, a DateRangePicker for a range of
 * days, and two AmountInputs for a range of numbers. A choice, the options and the dates go to the address as they are
 * picked; text and numbers go once typing pauses, one history entry each time the field is used (filter-draft.ts).
 *
 * The range of days and the range of numbers load only once a filter of either kind is in the bar, from one module of
 * their own: the calendar grid, the business-day calendars and the amount parser are most of a bar's weight, which a
 * bar of text and choices would otherwise load. While one loads, its field holds its width, its label and a control's
 * height, so the bar does not move when it comes. A module that fails to load, as after a deploy has replaced its
 * chunk, leaves that field saying so, and the rest of the bar and the page as they are. */

import { CatchBoundary } from "@tanstack/react-router";
import { Suspense, createContext, lazy, use, useId, useMemo } from "react";
import type { ReactElement, ReactNode } from "react";

import { useTelemetry } from "#shell/telemetry.ts";
import { SearchIcon } from "#vendor/lucide/search.tsx";

import { useComboboxAnchor } from "./combobox-anchor.ts";
import { ComboboxChip, ComboboxChips, ComboboxChipsInput } from "./combobox-chips.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
} from "./combobox.tsx";
import { chosenOf, optionLabel, optionsOf } from "./filter-definitions.ts";
import type {
  AnyFilterValue,
  ChoiceFilter,
  FilterDefinition,
  MultiChoiceFilter,
  TextFilter,
} from "./filter-definitions.ts";
import { useFilterDraft } from "./filter-draft.ts";
import type { FilterWrite } from "./filter-state.ts";
import { Field, FieldError, FieldLabel } from "./field.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "./input-group.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select.tsx";
import { Skeleton } from "./skeleton.tsx";

/** What a filter's control is given. */
interface FilterControlProps<TDefinition extends FilterDefinition> {
  readonly definition: TDefinition;
  /** The filter's value as the address holds it, or `undefined` while it is not active. */
  readonly value: AnyFilterValue | undefined;
  readonly onChange: (value: AnyFilterValue | undefined, write?: FilterWrite) => void;
}

/** A text filter: a search box whose text goes to the address once typing pauses. */
function TextControl({
  definition,
  value,
  onChange,
}: FilterControlProps<TextFilter>): ReactElement {
  const id = useId();
  const typed = useFilterDraft({
    commit: (text, replace) => {
      onChange(text, { replace });
      return true;
    },
    same: (left, right) => left === right,
    value: typeof value === "string" ? value : "",
  });
  return (
    <Field data-slot="filter" className="w-56" {...typed.group}>
      <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="search"
          autoComplete="off"
          placeholder={definition.placeholder}
          value={typed.draft}
          onChange={(event) => {
            typed.change(event.target.value);
          }}
        />
      </InputGroup>
    </Field>
  );
}

/** A choice: a Select of the options, after "Any", which clears it. */
function ChoiceControl({
  definition,
  value,
  onChange,
}: FilterControlProps<ChoiceFilter>): ReactElement {
  const id = useId();
  const items = [{ label: "Any", value: null }, ...optionsOf(definition)];
  return (
    <Field data-slot="filter" className="w-44">
      <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
      <Select
        items={items}
        value={typeof value === "string" ? value : null}
        onValueChange={(next: string | null) => {
          onChange(next ?? undefined);
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value ?? ""} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Several of the options: a multiple Combobox, its choices as chips, its list found by the options' labels. */
function MultiChoiceControl({
  definition,
  value,
  onChange,
}: FilterControlProps<MultiChoiceFilter>): ReactElement {
  const id = useId();
  const anchor = useComboboxAnchor();
  const labelOf = (option: string): string => optionLabel(definition, option);
  const chosen = chosenOf(value);
  return (
    <Field data-slot="filter" className="w-72">
      <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
      <Combobox
        multiple
        items={optionsOf(definition).map((option) => option.value)}
        itemToStringLabel={labelOf}
        value={[...chosen]}
        onValueChange={(next: string[]) => {
          onChange(next);
        }}
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(shown: readonly string[]) => (
              <>
                {shown.map((option) => (
                  <ComboboxChip key={option}>{labelOf(option)}</ComboboxChip>
                ))}
                <ComboboxChipsInput id={id} placeholder={shown.length === 0 ? "Any" : undefined} />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>No option matches.</ComboboxEmpty>
          <ComboboxList>
            {(option: string) => (
              <ComboboxItem key={option} value={option}>
                {labelOf(option)}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}

/** The range of days' control, loaded once a range of either kind is in the bar (filter-controls-ranges.tsx). */
const DateRangeControl = lazy(async () => {
  const { DateRangeControl: control } = await import("./filter-controls-ranges.tsx");
  return { default: control };
});

/** The range of numbers' control, from the same module as the range of days'. */
const NumberRangeControl = lazy(async () => {
  const { NumberRangeControl: control } = await import("./filter-controls-ranges.tsx");
  return { default: control };
});

/** The space a lazy control takes while its module loads: its field, of the width its own module gives it, its label,
 * and a block of a control's height, so nothing moves when it comes. It is busy, and holds nothing to focus or press. */
function ReservedControl({
  kind,
  label,
}: {
  readonly kind: "dateRange" | "numberRange";
  readonly label: string;
}): ReactElement {
  const parts = (
    <>
      <FieldLabel>{label}</FieldLabel>
      <Skeleton className="h-(--control-md-height) w-full" />
    </>
  );
  return kind === "dateRange" ? (
    <Field data-slot="filter" aria-busy="true" className="w-80">
      {parts}
    </Field>
  ) : (
    <Field data-slot="filter" aria-busy="true" className="w-64">
      {parts}
    </Field>
  );
}

/** The lazy control a boundary holds, for what its field shows when the module fails to load. */
const LazyFieldContext = createContext<{
  readonly kind: "dateRange" | "numberRange";
  readonly label: string;
}>({ kind: "dateRange", label: "" });

/** What a lazy control's field shows when its module fails to load: its label and why, in the reserved width. */
function FailedControl(): ReactElement {
  const { kind, label } = use(LazyFieldContext);
  return (
    <Field data-slot="filter" data-invalid className={kind === "dateRange" ? "w-80" : "w-64"}>
      <FieldLabel>{label}</FieldLabel>
      <FieldError>This filter could not load: reload the page to try again.</FieldError>
    </Field>
  );
}

/** The one key a lazy control's boundary holds: a module that failed to load fails again until the page reloads. */
function noReset(): number {
  return 0;
}

/** A lazy control, held in its reserved space while its module loads, and failing alone when it cannot. */
function LazyControl({
  kind,
  label,
  children,
}: {
  readonly kind: "dateRange" | "numberRange";
  readonly label: string;
  readonly children: ReactNode;
}): ReactElement {
  const telemetry = useTelemetry();
  const field = useMemo(() => ({ kind, label }), [kind, label]);
  return (
    <LazyFieldContext value={field}>
      <CatchBoundary
        getResetKey={noReset}
        errorComponent={FailedControl}
        onCatch={(error) => {
          telemetry.error(error, { source: "filter-bar" });
        }}
      >
        <Suspense fallback={<ReservedControl kind={kind} label={label} />}>{children}</Suspense>
      </CatchBoundary>
    </LazyFieldContext>
  );
}

/** A filter's control, by its kind. */
function FilterControl({
  definition,
  ...props
}: FilterControlProps<FilterDefinition>): ReactElement | null {
  switch (definition.kind) {
    case "text": {
      return <TextControl definition={definition} {...props} />;
    }
    case "choice": {
      return <ChoiceControl definition={definition} {...props} />;
    }
    case "multiChoice": {
      return <MultiChoiceControl definition={definition} {...props} />;
    }
    case "dateRange": {
      return (
        <LazyControl kind="dateRange" label={definition.label}>
          <DateRangeControl definition={definition} {...props} />
        </LazyControl>
      );
    }
    case "numberRange": {
      return (
        <LazyControl kind="numberRange" label={definition.label}>
          <NumberRangeControl definition={definition} {...props} />
        </LazyControl>
      );
    }
    default: {
      return null;
    }
  }
}

export { FilterControl };
export type { FilterControlProps };
