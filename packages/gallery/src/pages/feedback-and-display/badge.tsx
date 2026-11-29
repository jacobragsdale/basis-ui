/* Badge on the feedback and display page: every variant, with each status shown by an icon or a dot and a word as
 * well as its colour. */

import {
  ArrowUpRightIcon,
  Badge,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleXIcon,
  InfoIcon,
} from "@basis/ui";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

const plainVariants = ["default", "secondary", "outline", "ghost", "link"] as const;

/** Each status with a dot before its word. */
function DotBadges(): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="success" dot>
        Settled
      </Badge>
      <Badge variant="warning" dot>
        Pending
      </Badge>
      <Badge variant="info" dot>
        Indicative
      </Badge>
      <Badge variant="destructive" dot>
        Failed
      </Badge>
      <Badge variant="outline" dot>
        Draft
      </Badge>
    </div>
  );
}

function BadgeSection(): ReactElement {
  return (
    <Section
      title="Badge"
      description="A short label for a status or a count. A status badge pairs its colour with an icon or a dot and a word."
    >
      <div className="flex flex-wrap items-center gap-2">
        {plainVariants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="success">
          <CircleCheckIcon data-icon="inline-start" />
          Settled
        </Badge>
        <Badge variant="warning">
          <CircleAlertIcon data-icon="inline-start" />
          Pending
        </Badge>
        <Badge variant="info">
          <InfoIcon data-icon="inline-start" />
          Indicative
        </Badge>
        <Badge variant="destructive">
          <CircleXIcon data-icon="inline-start" />
          Failed
        </Badge>
      </div>
      <DotBadges />
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          render={
            <a href="#badge">
              Trades
              <ArrowUpRightIcon data-icon="inline-end" />
            </a>
          }
        />
        <Badge variant="secondary">12</Badge>
      </div>
    </Section>
  );
}

export { BadgeSection };
