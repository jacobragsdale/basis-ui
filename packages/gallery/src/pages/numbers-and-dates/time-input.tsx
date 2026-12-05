/* TimeInput: a time of day typed as 9:30, 0930, 930 or 9:30 pm and shown in 24 hours, stepped by Up and Down; a cut-off
 * within the desk's hours, stepped by 15 minutes; and one with seconds. */

import { Field, FieldDescription, FieldGroup, FieldLabel, TimeInput } from "@basis/ui";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

function TimeInputSection(): ReactElement {
  return (
    <Section
      title="TimeInput"
      description="A time of day in New York, such as a cut-off: typed as 9:30, 0930, 930, 9.30 or 9:30 pm and shown in 24 hours once left, stepped by Up and Down within its earliest and latest."
    >
      <FieldGroup className="max-w-sm">
        <Field>
          <FieldLabel htmlFor="time-cut-off">Cut-off</FieldLabel>
          <FieldDescription id="time-cut-off-description">
            Between 08:00 and 17:00; Up and Down step 15 minutes.
          </FieldDescription>
          <TimeInput
            id="time-cut-off"
            defaultValue={Temporal.PlainTime.from("15:00")}
            min={Temporal.PlainTime.from("08:00")}
            max={Temporal.PlainTime.from("17:00")}
            step={15}
            aria-describedby="time-cut-off-description"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="time-settles">Settles at</FieldLabel>
          <TimeInput id="time-settles" size="sm" />
        </Field>
        <Field>
          <FieldLabel htmlFor="time-stamped">Stamped at</FieldLabel>
          <TimeInput id="time-stamped" seconds defaultValue={Temporal.PlainTime.from("09:30:15")} />
        </Field>
      </FieldGroup>
    </Section>
  );
}

export { TimeInputSection };
