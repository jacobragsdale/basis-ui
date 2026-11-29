/* MetricStrip on the workbench page: a portfolio's figures at both sizes, with changes that rise as a gain and as a
 * loss. */

import { MetricStrip } from "@basis/ui";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

import { portfolio } from "./samples.tsx";

function MetricStripSection(): ReactElement {
  return (
    <Section
      title="MetricStrip"
      description="A row of figures, each a muted label over its value in tabular figures with an optional signed change, split by rules: more in view than a row of StatCards."
    >
      <div className="flex flex-col gap-6">
        <Demo label="default">
          <MetricStrip metrics={portfolio} />
        </Demo>
        <Demo label="sm">
          <MetricStrip size="sm" metrics={portfolio} />
        </Demo>
      </div>
    </Section>
  );
}

export { MetricStripSection };
