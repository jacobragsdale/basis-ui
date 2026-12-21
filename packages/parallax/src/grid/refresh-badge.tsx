/* What a status bar says of a refresh that failed, while the rows loaded before it still show. */

import { Badge } from "@basis/ui";
import type { ReactNode } from "react";

import { failedOf } from "./status.ts";
import type { Refresh } from "./status.ts";

/** The badge of a refresh that failed, with why on hover, or nothing for none. A narrow bar cuts its time first. */
function RefreshBadge({ refresh }: { readonly refresh: Refresh | null }): ReactNode {
  const failed = failedOf(refresh);
  return failed === null ? null : (
    <Badge
      variant="destructive"
      title={failed.title}
      render={<output />}
      className="min-w-24 shrink"
    >
      <span className="truncate">{failed.text}</span>
    </Badge>
  );
}

export { RefreshBadge };
