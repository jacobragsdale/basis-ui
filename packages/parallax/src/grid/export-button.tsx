/* Export: a click writes a CSV file of what the grid shows, with every digit. */

import { Button, DownloadIcon } from "@basis/ui";
import type { ReactNode } from "react";

import type { ExportFormat } from "#engine/messages.ts";

interface ExportButtonProps {
  /** Asks for an export in a format. */
  readonly onExport: (format: ExportFormat) => void;
}

/** The toolbar's Export button. */
function ExportButton({ onExport }: ExportButtonProps): ReactNode {
  return (
    <Button
      variant="outline"
      size="sm"
      title="Export the rows shown to CSV"
      aria-label="Export"
      onClick={() => {
        onExport("csv");
      }}
    >
      <DownloadIcon />
      <span className="@max-xl:sr-only">Export</span>
    </Button>
  );
}

export { ExportButton };
