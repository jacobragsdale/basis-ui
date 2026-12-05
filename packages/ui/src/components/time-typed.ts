/* What a TimeInput shows while a time is typed, as a date field keeps its draft (date-typed.ts): the text, until it is
 * taken as the field is left or Enter pressed, and once refused, the text and why. A value set from outside replaces
 * both, and an arrow key steps the time at once. */

import { useState } from "react";

import { readTime, steppedTime, timeText } from "./time-text.ts";
import type { TimeRules } from "./time-text.ts";

/** What was typed and not yet taken, with the value it was typed over and, once committed, why it cannot be taken,
 * and whether the value has since been `null`, as the refusal reported it. */
interface Draft {
  readonly text: string;
  readonly over: Temporal.PlainTime | null;
  readonly reason: string | undefined;
  readonly taken: boolean;
}

function sameTime(left: Temporal.PlainTime | null, right: Temporal.PlainTime | null): boolean {
  return left === null || right === null ? left === right : left.equals(right);
}

/** Whether the field still shows a draft: typing while the value is the one typed over; a refused time while the
 * value is `null`, or, until it has once been `null`, still the one it was typed over. */
function isLive(draft: Draft, current: Temporal.PlainTime | null): boolean {
  if (draft.reason === undefined) {
    return sameTime(draft.over, current);
  }
  return current === null || (!draft.taken && sameTime(draft.over, current));
}

/** A time as the field shows it, or nothing. */
function shownText(time: Temporal.PlainTime | null, seconds: boolean): string {
  return time === null ? "" : timeText(time, seconds);
}

interface TypedTime {
  readonly text: string;
  readonly reason: string | undefined;
  readonly type: (text: string) => void;
  /** Takes what was typed, as the field is left or Enter pressed. */
  readonly commit: () => void;
  /** Steps the time, the one typed if it reads, by `step` minutes: up for 1, down for -1. */
  readonly stepBy: (direction: 1 | -1) => void;
}

/** The field's text: what was typed while the value is still the one it was typed over, and otherwise the value. */
function useTypedTime(
  current: Temporal.PlainTime | null,
  change: (next: Temporal.PlainTime | null) => void,
  { rules, step }: { readonly rules: TimeRules; readonly step: number },
): TypedTime {
  const [draft, setDraft] = useState<Draft | null>(null);
  if (draft?.reason !== undefined && !draft.taken && current === null) {
    setDraft({ ...draft, taken: true });
  }
  const live = draft !== null && isLive(draft, current) ? draft : null;
  return {
    commit: () => {
      if (live === null || live.reason !== undefined) {
        return;
      }
      if (live.text.trim() === "") {
        setDraft(null);
        change(null);
        return;
      }
      const reading = readTime(live.text, rules);
      setDraft(reading.ok ? null : { ...live, reason: reading.reason });
      change(reading.ok ? reading.value : null);
    },
    reason: live?.reason,
    stepBy: (direction) => {
      const typed = live === null ? undefined : readTime(live.text, rules);
      const from = typed?.ok === true ? typed.value : current;
      setDraft(null);
      change(steppedTime(from, { direction, rules, step }));
    },
    text: live?.text ?? shownText(current, rules.seconds),
    type: (text) => {
      setDraft({ over: current, reason: undefined, taken: false, text });
    },
  };
}

export { sameTime, useTypedTime };
export type { TypedTime };
