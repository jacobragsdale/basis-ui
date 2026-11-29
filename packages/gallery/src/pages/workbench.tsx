/* The workbench family: the firm's own parts for a dense page of records, SectionHeader, MetricStrip, MasterDetail,
 * StatusDot, CopyButton and Timeline, each in its section's module under workbench/ with its tests beside it. */

import type { ReactElement } from "react";

import { CopyButtonSection } from "./workbench/copy-button.tsx";
import { MasterDetailSection } from "./workbench/master-detail.tsx";
import { MetricStripSection } from "./workbench/metric-strip.tsx";
import { SectionHeaderSection } from "./workbench/section-header.tsx";
import { StatusDotSection } from "./workbench/status-dot.tsx";
import { TimelineSection } from "./workbench/timeline.tsx";

function Workbench(): ReactElement {
  return (
    <>
      <SectionHeaderSection />
      <MetricStripSection />
      <MasterDetailSection />
      <StatusDotSection />
      <CopyButtonSection />
      <TimelineSection />
    </>
  );
}

export { Workbench };
