/* Timeline on the workbench page: a settled trade's lifecycle, oldest first, and a failed one's with its detail. */

import { Timeline } from "@basis/ui";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

import { statusLook, trades } from "./fixtures.ts";
import { eventsOf } from "./samples.tsx";

/** A trade that settled and one that failed. */
const shown = trades.filter((trade) => trade.status !== "allocated");

function TimelineSection(): ReactElement {
  return (
    <Section
      title="Timeline"
      description="What happened to a record, in order: each event's time, who did it, what happened and its status as a dot, on a line that joins them."
    >
      <div className="flex flex-wrap gap-8">
        {shown.map((trade) => (
          <Demo
            key={trade.id}
            label={`${trade.id}, ${statusLook[trade.status].label.toLowerCase()}`}
          >
            <Timeline
              aria-label={`${trade.id} history`}
              events={eventsOf(trade)}
              className="w-72"
            />
          </Demo>
        ))}
      </div>
    </Section>
  );
}

export { TimelineSection };
