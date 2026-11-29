/* StatusDot on the workbench page: each status with its label, and dots alone in a dense table, named by their
 * aria-label. */

import {
  StatusDot,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@basis/ui";
import type { ReactElement } from "react";

import { Demo } from "#pages/navigation-and-layout/demo.tsx";
import { Section } from "#pages/section.tsx";

import { statusLook, trades } from "./fixtures.ts";

const variants = ["neutral", "success", "warning", "info", "destructive"] as const;

function StatusDotSection(): ReactElement {
  return (
    <Section
      title="StatusDot"
      description="A status as a small dot in its colour, with its label beside it or an aria-label naming it, for a dense row where a Badge is too wide."
    >
      <div className="flex flex-col gap-6">
        <Demo label="each variant, labelled">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {variants.map((variant) => (
              <StatusDot key={variant} variant={variant}>
                {variant}
              </StatusDot>
            ))}
          </div>
        </Demo>
        <Demo label="alone, named by aria-label, in a table">
          <Table aria-label="Trades by status">
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>Trade</TableHead>
                <TableHead>Issue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trades.map((trade) => (
                <TableRow key={trade.id}>
                  <TableCell>
                    <StatusDot
                      variant={statusLook[trade.status].variant}
                      aria-label={statusLook[trade.status].label}
                    />
                  </TableCell>
                  <TableCell>{trade.id}</TableCell>
                  <TableCell>{trade.issuer}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Demo>
      </div>
    </Section>
  );
}

export { StatusDotSection };
