/* CopyButton on the workbench page: beside a CUSIP and an ISIN, at its default size and look and at `icon-sm` in
 * `outline`. */

import { CopyButton } from "@basis/ui";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

function CopyButtonSection(): ReactElement {
  return (
    <Section
      title="CopyButton"
      description="An icon button that copies an identifier to the clipboard; its icon is a check in the success colour for a second after, with no motion, and a screen reader hears Copied."
    >
      <div className="flex flex-wrap gap-8">
        <Demo label="ghost, icon-xs (the default)">
          <p className="flex items-center gap-1 font-mono text-sm">
            91282CLN9
            <CopyButton value="91282CLN9" label="Copy CUSIP" />
          </p>
        </Demo>
        <Demo label="outline, icon-sm">
          <p className="flex items-center gap-2 font-mono text-sm">
            US91282CLN91
            <CopyButton value="US91282CLN91" label="Copy ISIN" variant="outline" size="icon-sm" />
          </p>
        </Demo>
      </div>
    </Section>
  );
}

export { CopyButtonSection };
