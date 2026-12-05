/* Price32Input: a Treasury price typed the way a trader types it, in 32nds, `99-16`, `99-16+` or `99-162`, or as a
 * decimal, `99.5`, or a bare handle, `99`, read by `parsePrice32` and echoed as the decimal under the input, `=
 * 99.515625`, as AmountInput echoes an amount. Once the field is left, a price it read shows in 32nds, as
 * `formatThirtySeconds` writes it, so `99.5` becomes `99-16`; and a price it holds is always the one it shows, since a
 * decimal between two eighths of a 32nd is refused with the nearest rather than rounded.
 *
 * Its value is AmountInput's shape: the price as a number, `null` while the field is empty, and the text itself while
 * it reads as no price, so no form takes it for one, with the parser's reason as the field's error once the field has
 * been left; `price32Schema` gives a form's check the same reason. It draws the field's error line, so a form passes it
 * the field's errors rather than drawing a FieldError of its own. */

import { useId, useState } from "react";
import type { ComponentProps, FocusEvent, ReactElement } from "react";

import { parsePrice32 } from "#numbers/price-32.ts";
import { formatThirtySeconds } from "#numbers/thirty-seconds.ts";

import { idList, useControlled } from "./field-state.ts";
import { FieldError } from "./field.tsx";
import { InputGroup, InputGroupInput } from "./input-group.tsx";
import { exactText } from "./num-text.ts";

type FieldErrors = NonNullable<ComponentProps<typeof FieldError>["errors"]>;

/** What Price32Input holds: the price, `null` while empty, or the text while it reads as no price. */
type Price32Held = number | string | null;

interface Price32InputProps extends Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "children" | "size"
> {
  /** The field's height: the select's default, or `sm` for a dense row. */
  readonly size?: "default" | "sm" | undefined;
  /** The price, `null` for an empty field, or the text while it reads as no price. Leave it out for an uncontrolled
   * field. */
  readonly value?: Price32Held | undefined;
  /** The value an uncontrolled field starts with, as `value` takes it. */
  readonly defaultValue?: Price32Held | undefined;
  /** Called with the new value as the person types, once each time it changes. */
  readonly onValueChange?: ((value: Price32Held) => void) | undefined;
  /** The form's errors for the field, such as TanStack Form's `field.state.meta.errors`, shown under the input. */
  readonly errors?: FieldErrors | undefined;
}

/** The value a text gives: `null` for none, the price it reads as, or the text itself. */
function valueOf(text: string): Price32Held {
  if (text.trim() === "") {
    return null;
  }
  const reading = parsePrice32(text);
  return reading.ok ? reading.value : text;
}

/** A value as the field shows it: a price in 32nds, as `formatThirtySeconds` writes it, when that reads back as the
 * price, and otherwise its decimal, which the field then refuses with the nearest, so no price is shown rounded. */
function valueText(value: Price32Held): string {
  if (value === null || typeof value === "string") {
    return value ?? "";
  }
  const written = formatThirtySeconds(value);
  const back = parsePrice32(written);
  return back.ok && back.value === value ? written : String(value);
}

/** The decimal under the input while its text reads as a price, such as `= 99.515625`. */
function echoOf(text: string): string | undefined {
  const reading = text.trim() === "" ? undefined : parsePrice32(text);
  return reading?.ok === true ? `= ${exactText(String(reading.value))}` : undefined;
}

/** What was typed, the value it was typed over, and whether the value has since been what it reads as. */
interface Typed {
  readonly text: string;
  readonly over: Price32Held;
  readonly taken: boolean;
}

/** Whether the field still shows what was typed, as AmountInput keeps it: while the value is what the text reads as,
 * and for text that reads as no price, while the value is `null` or the one it was typed over, until the value has
 * once been the text; so a value set from outside, such as a form's reset, replaces it. */
function keeps(typed: Typed, reading: Price32Held, current: Price32Held): boolean {
  if (reading === current) {
    return true;
  }
  return (
    !typed.taken && typeof reading === "string" && (current === null || current === typed.over)
  );
}

/** The text the field shows, what was typed while `keeps` holds, and the price in 32nds once the field is left; the
 * parse reason waits until the field has been left once, so it does not flash while a price is half typed. */
function usePriceText({
  value,
  defaultValue = null,
  onValueChange,
}: Pick<Price32InputProps, "value" | "defaultValue" | "onValueChange">): {
  readonly text: string;
  readonly reason: string | undefined;
  readonly type: (text: string) => void;
  readonly leave: () => void;
} {
  const [current, change] = useControlled({
    initial: () => defaultValue,
    onChange: onValueChange,
    same: (left, right) => left === right,
    value,
  });
  const [typed, setTyped] = useState<Typed | null>(null);
  const [left, setLeft] = useState(false);
  const reading = typed === null ? null : valueOf(typed.text);
  if (typed !== null && !typed.taken && reading === current) {
    setTyped({ ...typed, taken: true });
  }
  const text = typed !== null && keeps(typed, reading, current) ? typed.text : valueText(current);
  const parsed = text.trim() === "" ? undefined : parsePrice32(text);
  return {
    leave: () => {
      setLeft(true);
      // A price read shows in 32nds once the field is left; text that reads as none stays as typed.
      if (typeof valueOf(text) !== "string") {
        setTyped(null);
      }
    },
    reason: left && parsed?.ok === false ? parsed.reason : undefined,
    text,
    type: (next) => {
      setTyped({ over: current, taken: false, text: next });
      change(valueOf(next));
    },
  };
}

type FieldProps = Omit<Price32InputProps, "className" | "errors" | "size">;

/** The field's state, with the props of its input: the app's, then the text and the handlers that read it. */
function usePriceField({
  id,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: FieldProps): {
  readonly input: ComponentProps<"input">;
  readonly inputId: string;
  readonly echo: string | undefined;
  readonly reason: string | undefined;
} {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const price = usePriceText({ defaultValue, onValueChange, value });
  const echo = echoOf(price.text);
  return {
    echo,
    input: {
      autoComplete: "off",
      spellCheck: false,
      ...props,
      "aria-describedby": idList(
        echo === undefined ? undefined : `${inputId}-echo`,
        `${inputId}-error`,
        describedBy,
      ),
      "aria-invalid": price.reason === undefined ? ariaInvalid : true,
      id: inputId,
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        price.leave();
        onBlur?.(event);
      },
      onChange: (event) => {
        price.type(event.target.value);
      },
      value: price.text,
    },
    inputId,
    reason: price.reason,
  };
}

/** A price field in 32nds. Label it with a FieldLabel's `htmlFor` and this `id`, and put it in a `Field`; it draws the
 * line under the input that echoes the decimal, and the error line.
 *
 * @use For a Treasury price a trader types, in 32nds or as a decimal. For an amount or a rate, use AmountInput; to
 * show a price in 32nds, Price32.
 * @see Field, FieldLabel, price32Schema, parsePrice32, Price32, AmountInput, FormPrice32Field
 *
 * @example
 * ```tsx
 * import { Field, FieldLabel, Price32Input } from "@basis/ui";
 *
 * <Field>
 *   <FieldLabel htmlFor="price">Price</FieldLabel>
 *   <Price32Input id="price" defaultValue={99.515625} onValueChange={() => undefined} />
 * </Field>;
 * ```
 */
function Price32Input({ className, errors, size, ...props }: Price32InputProps): ReactElement {
  const field = usePriceField(props);
  return (
    <div data-slot="field-content" className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="font-mono tabular-nums">
        <InputGroup className={className} size={size}>
          <InputGroupInput {...field.input} />
        </InputGroup>
      </div>
      {field.echo === undefined ? null : (
        <output
          id={`${field.inputId}-echo`}
          htmlFor={field.inputId}
          data-slot="price-32-input-echo"
          className="text-sm text-muted-foreground tabular-nums"
        >
          {field.echo}
        </output>
      )}
      <FieldError
        id={`${field.inputId}-error`}
        errors={field.reason === undefined ? errors : [field.reason]}
      />
    </div>
  );
}

export { Price32Input };
export type { Price32Held, Price32InputProps };
