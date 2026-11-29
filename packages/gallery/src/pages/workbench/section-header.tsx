/* SectionHeader on the workbench page: a title alone, and one with its count, description and actions. */

import { Button, ButtonGroup, SectionHeader } from "@basis/ui";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

function SectionHeaderSection(): ReactElement {
  return (
    <Section
      title="SectionHeader"
      description="The heading of a group of cards or panels within a page, a step under the page's title, with an optional count, a line under it and its actions at its end."
    >
      <div className="flex flex-col gap-6">
        <Demo label="title alone">
          <SectionHeader level="h3" title="Positions" />
        </Demo>
        <Demo label="with its count, description and actions">
          <SectionHeader
            level="h3"
            title="Open orders"
            count={12}
            description="Working on the desk, as of 2:15 p.m."
            actions={
              <ButtonGroup>
                <Button variant="outline" size="sm">
                  Export
                </Button>
                <Button size="sm">New order</Button>
              </ButtonGroup>
            }
          />
        </Demo>
      </div>
    </Section>
  );
}

export { SectionHeaderSection };
