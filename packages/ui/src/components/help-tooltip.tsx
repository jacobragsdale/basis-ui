/* HelpTooltip: an accessible info-button tooltip for inline financial definitions and methodology notes (e.g. DV01,
 * OAS, modified duration) beside a field label or column header. */

import type { ReactElement, ReactNode } from "react";

import { InfoIcon } from "#vendor/lucide/info.tsx";

import { Button } from "./button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

interface HelpTooltipProps {
  /** Explanation shown when the user hovers or focuses the info icon. */
  readonly children: ReactNode;
  /** Accessible name for the trigger button; `"More information"` by default. */
  readonly label?: string | undefined;
  /** Side of the trigger where the tooltip opens; `"top"` by default. */
  readonly side?: "top" | "right" | "bottom" | "left" | undefined;
  /** Extra placement classes for the trigger button. */
  readonly className?: string | undefined;
}

/** An inline help trigger that reveals a concise definition or methodology note on hover or keyboard focus.
 *
 * @use Beside a financial term, form label, or KPI heading to explain a calculation without cluttering the layout.
 * @see Tooltip, FieldDescription, StatCard
 *
 * @example
 * ```tsx
 * import { HelpTooltip } from "@basis/ui";
 *
 * <span className="inline-flex items-center gap-1">
 *   DV01
 *   <HelpTooltip label="About DV01">Dollar value of a one-basis-point parallel shift in yield.</HelpTooltip>
 * </span>;
 * ```
 */
function HelpTooltip({
  children,
  label = "More information",
  side = "top",
  className,
}: HelpTooltipProps): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            data-slot="help-tooltip"
            aria-label={label}
            className={className}
          />
        }
      >
        <InfoIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

export { HelpTooltip };
export type { HelpTooltipProps };
