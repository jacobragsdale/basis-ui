/* TimeInput: a time of day, such as a cut-off or a settlement time, as a `Temporal.PlainTime` in the desk's wall-clock
 * time, New York's. It is a text input in the mono face with no popup: it takes `9:30`, `0930`, `930`, `9.30`, `14:05`
 * and `9:30 pm` (time-text.ts reads them) as the field is left or Enter pressed, and shows the time back in 24 hours,
 * `09:30`, or `09:30:15` with `seconds`. Up and Down step it by `step` minutes, to whole multiples of `step`, within
 * `min` and `max`.
 *
 * A typed time it cannot take, not a time or outside its bounds, leaves the value `null` and says why, as the field's
 * error, as a date field does. It draws its error line, so a form passes it the field's errors rather than drawing a
 * FieldError of its own. */

import { useId } from "react";
import type { ComponentProps, FocusEvent, KeyboardEvent, ReactElement } from "react";

import { idList, useControlled } from "./field-state.ts";
import { FieldError } from "./field.tsx";
import { InputGroup, InputGroupInput } from "./input-group.tsx";
import { sameTime, useTypedTime } from "./time-typed.ts";
import type { TypedTime } from "./time-typed.ts";

type FieldErrors = NonNullable<ComponentProps<typeof FieldError>["errors"]>;

interface TimeInputProps extends Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "min" | "max" | "step" | "children" | "size"
> {
  /** The field's height: the select's default, or `sm` for a dense row. */
  readonly size?: "default" | "sm" | undefined;
  /** The time, or `null` for none. Leave it out for an uncontrolled field. */
  readonly value?: Temporal.PlainTime | null | undefined;
  /** The time an uncontrolled field starts at; none unless set. */
  readonly defaultValue?: Temporal.PlainTime | null | undefined;
  /** Called with the time when one is typed and taken or stepped, and with `null` when the field is emptied or what
   * was typed cannot be taken. A parent that keeps only times may ignore `null`: the refused text and its reason stay
   * until the parent sets another time. */
  readonly onValueChange?: ((value: Temporal.PlainTime | null) => void) | undefined;
  /** The earliest time the field takes; midnight unless set. */
  readonly min?: Temporal.PlainTime | undefined;
  /** The latest time the field takes; 23:59 unless set. */
  readonly max?: Temporal.PlainTime | undefined;
  /** The minutes Up and Down step by; 1 unless set. */
  readonly step?: number | undefined;
  /** Whether the field takes and shows seconds, `09:30:15`; hours and minutes only unless set. */
  readonly seconds?: boolean | undefined;
  /** The form's errors for the field, such as TanStack Form's `field.state.meta.errors`, shown under the input. */
  readonly errors?: FieldErrors | undefined;
}

type FieldProps = Omit<TimeInputProps, "className" | "errors" | "size">;

/** Enter takes what was typed, and Up and Down step the time, in place of moving the caret. */
function handleKey(event: KeyboardEvent<HTMLInputElement>, typed: TypedTime): void {
  if (event.key === "Enter") {
    typed.commit();
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    typed.stepBy(event.key === "ArrowUp" ? 1 : -1);
  }
}

/** The props of the field's input: the app's, then the typed text and the handlers that commit and step it. */
/** The field's time, the app's or its own, and what was typed. */
function useTime({
  value,
  defaultValue = null,
  onValueChange,
  min,
  max,
  step = 1,
  seconds = false,
}: Pick<
  TimeInputProps,
  "value" | "defaultValue" | "onValueChange" | "min" | "max" | "step" | "seconds"
>): TypedTime {
  const [current, change] = useControlled({
    initial: () => defaultValue,
    onChange: onValueChange,
    same: sameTime,
    value,
  });
  return useTypedTime(current, change, { rules: { max, min, seconds }, step });
}

function useTimeField({
  id,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  step,
  seconds = false,
  onBlur,
  onKeyDown,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: FieldProps): {
  readonly input: ComponentProps<"input">;
  readonly errorId: string;
  readonly reason: string | undefined;
} {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const typed = useTime({ defaultValue, max, min, onValueChange, seconds, step, value });
  return {
    errorId: `${inputId}-error`,
    input: {
      autoComplete: "off",
      placeholder: seconds ? "HH:MM:SS" : "HH:MM",
      spellCheck: false,
      ...props,
      "aria-describedby": idList(`${inputId}-error`, describedBy),
      "aria-invalid": typed.reason === undefined ? ariaInvalid : true,
      id: inputId,
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        typed.commit();
        onBlur?.(event);
      },
      onChange: (event) => {
        typed.type(event.target.value);
      },
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        handleKey(event, typed);
        onKeyDown?.(event);
      },
      value: typed.text,
    },
    reason: typed.reason,
  };
}

/** A time-of-day field. Label it with a FieldLabel's `htmlFor` and this `id`, and put it in a `Field`; it draws the
 * error line under the input.
 *
 * @use For a time of day a desk types, such as a cut-off or a settlement time, in New York's wall-clock time. For a
 * date, use DatePicker; for a moment shown, DateTime.
 * @see Field, FieldLabel, DatePicker, FormTimeField, DateTime
 *
 * @example
 * ```tsx
 * import { Field, FieldLabel, TimeInput } from "@basis/ui";
 *
 * <Field>
 *   <FieldLabel htmlFor="cut-off">Cut-off</FieldLabel>
 *   <TimeInput
 *     id="cut-off"
 *     defaultValue={Temporal.PlainTime.from("15:00")}
 *     min={Temporal.PlainTime.from("08:00")}
 *     max={Temporal.PlainTime.from("17:00")}
 *     step={15}
 *   />
 * </Field>;
 * ```
 */
function TimeInput({ className, errors, size, ...props }: TimeInputProps): ReactElement {
  const field = useTimeField(props);
  return (
    <div data-slot="field-content" className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="font-mono tabular-nums">
        <InputGroup className={className} size={size}>
          <InputGroupInput {...field.input} />
        </InputGroup>
      </div>
      <FieldError
        id={field.errorId}
        errors={field.reason === undefined ? errors : [field.reason]}
      />
    </div>
  );
}

export { TimeInput };
export type { TimeInputProps };
