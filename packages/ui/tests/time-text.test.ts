import { describe, expect, test } from "vite-plus/test";

import { parseTimeOfDay, readTime, steppedTime, timeText } from "#components/time-text.ts";
import type { TimeRules } from "#components/time-text.ts";

/** The time a text reads as, written `HH:MM:SS`, or the reason it reads as none. */
function read(text: string, seconds = false): string {
  const result = parseTimeOfDay(text, seconds);
  return result.ok ? result.value.toString() : result.reason;
}

const time = (text: string): Temporal.PlainTime => Temporal.PlainTime.from(text);
const anyTime: TimeRules = { max: undefined, min: undefined, seconds: false };

describe("parseTimeOfDay", () => {
  test.each([
    ["9:30", "09:30:00"],
    ["09:30", "09:30:00"],
    ["930", "09:30:00"],
    ["0930", "09:30:00"],
    ["9.30", "09:30:00"],
    ["14:05", "14:05:00"],
    ["1405", "14:05:00"],
    ["9", "09:00:00"],
    ["17", "17:00:00"],
    ["0:00", "00:00:00"],
    ["23:59", "23:59:00"],
    ["9:30 pm", "21:30:00"],
    ["9:30pm", "21:30:00"],
    ["9:30 PM", "21:30:00"],
    ["9:30 p.m.", "21:30:00"],
    ["9 am", "09:00:00"],
    ["12 am", "00:00:00"],
    ["12:15 pm", "12:15:00"],
    [" 9:30 ", "09:30:00"],
  ])("reads %j as %s", (text, shown) => {
    expect(read(text)).toBe(shown);
  });

  test.each([
    ["9:30:15", "09:30:15"],
    ["093015", "09:30:15"],
    ["93015", "09:30:15"],
    ["9:30", "09:30:00"],
    ["9:30:15 pm", "21:30:15"],
  ])("with seconds, reads %j as %s", (text, shown) => {
    expect(read(text, true)).toBe(shown);
  });

  test.each([
    ["", '"" is not a time of day: write it as 09:30, 930 or 9:30 pm.'],
    ["nine", '"nine" is not a time of day: write it as 09:30, 930 or 9:30 pm.'],
    ["9:3", '"9:3" is not a time of day: write it as 09:30, 930 or 9:30 pm.'],
    ["24:00", '"24:00" is not a time of day: a day runs from 00:00 to 23:59.'],
    ["9:60", '"9:60" is not a time of day: a day runs from 00:00 to 23:59.'],
    ["13 pm", '"13 pm" is not a time of day: a day runs from 00:00 to 23:59.'],
    ["0 am", '"0 am" is not a time of day: a day runs from 00:00 to 23:59.'],
    ["9:30:15", '"9:30:15" has seconds: this field takes hours and minutes, such as 09:30.'],
    ["093015", '"093015" has seconds: this field takes hours and minutes, such as 09:30.'],
    ["1234567", '"1234567" is not a time of day: write it as 09:30, 930 or 9:30 pm.'],
  ])("refuses %j: %s", (text, reason) => {
    expect(read(text)).toBe(reason);
  });

  test("with seconds, refuses seconds past 59 and names the shape with seconds", () => {
    expect([read("9:30:60", true), read("x", true)]).toStrictEqual([
      '"9:30:60" is not a time of day: a day runs from 00:00 to 23:59.',
      '"x" is not a time of day: write it as 09:30:00, 093000 or 9:30 pm.',
    ]);
  });
});

describe("readTime", () => {
  const desk: TimeRules = { max: time("17:00"), min: time("08:00"), seconds: false };

  test("takes a time within the field's earliest and latest, and names the bound it passes", () => {
    const results = ["8:00", "17:00", "7:59", "5:01 pm"].map((text) => {
      const reading = readTime(text, desk);
      return reading.ok ? reading.value.toString() : reading.reason;
    });
    expect(results).toStrictEqual([
      "08:00:00",
      "17:00:00",
      "07:59 is before 08:00, the earliest time this field takes.",
      "17:01 is after 17:00, the latest time this field takes.",
    ]);
  });
});

describe("steppedTime", () => {
  test.each([
    { direction: 1, from: "09:30", step: 1, to: "09:31" },
    { direction: -1, from: "09:30", step: 1, to: "09:29" },
    { direction: 1, from: "09:32", step: 15, to: "09:45" },
    { direction: 1, from: "09:45", step: 15, to: "10:00" },
    { direction: -1, from: "09:32", step: 15, to: "09:30" },
    { direction: -1, from: "09:30", step: 15, to: "09:15" },
    { direction: -1, from: "09:30:15", step: 1, to: "09:30" },
    { direction: 1, from: "23:59", step: 1, to: "23:59" },
    { direction: -1, from: "00:00", step: 1, to: "00:00" },
  ] as const)(
    "$from steps by $direction × $step minutes to $to",
    ({ direction, from, step, to }) => {
      const stepped = steppedTime(time(from), { direction, rules: anyTime, step });
      expect(timeText(stepped, false)).toBe(to);
    },
  );

  test("holds to the field's earliest and latest, and starts from them with no time", () => {
    const rules: TimeRules = { max: time("17:00"), min: time("08:00"), seconds: false };
    const stepped = [
      steppedTime(time("16:59"), { direction: 1, rules, step: 5 }),
      steppedTime(time("08:02"), { direction: -1, rules, step: 5 }),
      steppedTime(null, { direction: 1, rules, step: 5 }),
      steppedTime(null, { direction: -1, rules, step: 5 }),
      steppedTime(null, { direction: 1, rules: anyTime, step: 5 }),
    ];
    expect(stepped.map((each) => timeText(each, false))).toStrictEqual([
      "17:00",
      "08:00",
      "08:00",
      "17:00",
      "00:00",
    ]);
  });
});
