/* AuditDiff: structured before-and-after field comparison for trade amendments, approval reviews, and audit logs. */

import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";

import { DateTime } from "./date-time.tsx";
import type { DateTimeValue } from "./date-time-text.ts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table.tsx";

/** One field change shown in `AuditDiff`. */
interface AuditChange {
  /** Human-readable field label, such as `"Price"` or `"Counterparty"`. */
  readonly field: string;
  /** Previous value before the edit. */
  readonly before: ReactNode;
  /** New value after the edit. */
  readonly after: ReactNode;
}

interface AuditDiffProps {
  /** Field-level changes to display. */
  readonly changes: readonly AuditChange[];
  /** Optional heading shown above the table, such as `"Amendment #2"`. */
  readonly title?: string | undefined;
  /** Optional user name or id who made the change. */
  readonly actor?: string | undefined;
  /** Optional timestamp of the change, formatted with zone via `DateTime`. */
  readonly timestamp?: DateTimeValue | undefined;
  /** Copy shown when `changes` is empty; `"No field changes."` by default. */
  readonly emptyText?: string | undefined;
  /** Optional placement classes on the outer container. */
  readonly className?: string | undefined;
}

function AuditHeader({
  title,
  actor,
  timestamp,
}: Pick<AuditDiffProps, "title" | "actor" | "timestamp">): ReactElement | null {
  if (title === undefined && actor === undefined && timestamp === undefined) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted px-3 py-2 text-xs">
      {title === undefined ? null : <span className="font-medium text-foreground">{title}</span>}
      <div className="flex items-center gap-2 text-muted-foreground">
        {actor === undefined ? null : <span>{actor}</span>}
        {timestamp === undefined ? null : <DateTime value={timestamp} showZone />}
      </div>
    </div>
  );
}

/** Shows structured before-and-after field changes for trade amendments, four-eyes approvals, and audit trails.
 *
 * @use Inside an approval dialog, MakerCheckerBanner detail pane, or Timeline event to compare previous and proposed
 * values side by side.
 * @see MakerCheckerBanner, Timeline, DescriptionList
 *
 * @example
 * ```tsx
 * import { AuditDiff } from "@basis/ui";
 *
 * <AuditDiff
 *   title="Amendment #2"
 *   actor="A. Rivera"
 *   changes={[{ after: "99.2500", before: "99.1875", field: "Price" }]}
 * />;
 * ```
 */
function AuditDiff({
  changes,
  title,
  actor,
  timestamp,
  emptyText = "No field changes.",
  className,
}: AuditDiffProps): ReactElement {
  return (
    <div
      data-slot="audit-diff"
      className={cn("overflow-hidden rounded-lg border border-border bg-card", className)}
    >
      <AuditHeader title={title} actor={actor} timestamp={timestamp} />
      {changes.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <Table density="condensed">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Field</TableHead>
              <TableHead scope="col">Before</TableHead>
              <TableHead scope="col">After</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map(({ field, before, after }) => (
              <TableRow key={field}>
                <TableCell>
                  <span className="font-medium">{field}</span>
                </TableCell>
                <TableCell>
                  <span className="text-muted-foreground line-through">{before}</span>
                </TableCell>
                <TableCell>
                  <span className="font-medium text-foreground">{after}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

export { AuditDiff };
export type { AuditChange, AuditDiffProps };
