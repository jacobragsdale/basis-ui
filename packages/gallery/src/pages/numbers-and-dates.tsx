/* The numbers and dates family, the firm's own components: Num, Money, Pct, Bps, Price32 and DateTime, which show
 * values by parallax's rules so a number reads the same here as in the grid; AmountInput and Price32Input;
 * AsOfDatePicker, DatePicker, MonthPicker and DateRangePicker on the SIFMA calendar; TimeInput; and a ticket on
 * TanStack Form that uses them. Each section's module is under numbers-and-dates/, with its tests beside it. */

import type { ReactElement } from "react";

import { AmountInputSection } from "./numbers-and-dates/amount-input.tsx";
import { Price32InputSection } from "./numbers-and-dates/price-32-input.tsx";
import { TimeInputSection } from "./numbers-and-dates/time-input.tsx";
import {
  AsOfDatePickerSection,
  DatePickerSection,
  DateRangePickerSection,
  MonthPickerSection,
} from "./numbers-and-dates/date-pickers.tsx";
import {
  BpsSection,
  DateTimeSection,
  FormattedSection,
  MoneySection,
  NumSection,
  PctSection,
  Price32Section,
  SignedSection,
} from "./numbers-and-dates/display.tsx";
import { DescriptionListSection } from "./numbers-and-dates/description-list.tsx";
import { TicketFormSection } from "./numbers-and-dates/ticket-form.tsx";

function NumbersAndDates(): ReactElement {
  return (
    <div className="flex flex-col gap-8">
      <NumSection />
      <MoneySection />
      <PctSection />
      <BpsSection />
      <Price32Section />
      <DateTimeSection />
      <FormattedSection />
      <SignedSection />
      <DescriptionListSection />
      <AmountInputSection />
      <Price32InputSection />
      <AsOfDatePickerSection />
      <DatePickerSection />
      <MonthPickerSection />
      <DateRangePickerSection />
      <TimeInputSection />
      <TicketFormSection />
    </div>
  );
}

export { NumbersAndDates };
