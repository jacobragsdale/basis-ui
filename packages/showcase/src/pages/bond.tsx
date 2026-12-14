/* A bond: its figures in a strip, its terms in a description list, its identifiers to copy, its price at the close in
 * 32nds, and its coupon schedule as a table. */

import {
  Badge,
  Bps,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  DescriptionList,
  ErrorAlert,
  MetricStrip,
  Money,
  Num,
  Page,
  Pct,
  Price32,
  SectionHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@basis/ui";
import { useParams } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useBond, useCoupons } from "#api/client.ts";
import type { Bond } from "#api/client.ts";
import { businessDate } from "#data/business-date.ts";

/** The bond's figures at the close, in a strip above its terms. */
function Figures({ bond }: { readonly bond: Bond }): ReactElement {
  return (
    <MetricStrip
      metrics={[
        { label: "Price", value: <Price32 value={bond.price} precision="quarters" /> },
        { label: "Yield", value: <Pct value={bond.yield} decimals={3} /> },
        { label: "Spread", value: <Bps value={bond.spread} decimals={1} /> },
        { label: "Duration", value: <Num value={bond.duration} decimals={2} /> },
        {
          label: "Outstanding",
          value: <Money value={bond.amount_outstanding} abbreviate="M" decimals={1} />,
        },
      ]}
    />
  );
}

function Terms({ bond }: { readonly bond: Bond }): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Closed at <Price32 value={bond.price} precision="quarters" />
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DescriptionList
          columns={3}
          items={[
            { description: bond.issuer, term: "Issuer" },
            { description: `${bond.sector}, rated ${bond.rating}`, term: "Sector" },
            {
              description: (
                <span className="inline-flex items-center gap-1">
                  {bond.isin}
                  <CopyButton value={bond.isin} label="Copy the ISIN" />
                </span>
              ),
              term: "ISIN",
            },
            { description: <Pct value={bond.coupon_rate} decimals={3} />, term: "Coupon" },
            { description: `${String(bond.frequency)} a year, ${bond.day_count}`, term: "Pays" },
            { description: `${bond.issued} to ${bond.maturity}`, term: "Term" },
            { description: <Pct value={bond.yield} decimals={3} />, term: "Yield" },
            { description: <Bps value={bond.spread} decimals={1} />, term: "Spread" },
            { description: <Num value={bond.duration} decimals={2} />, term: "Duration" },
            {
              description: <Money value={bond.amount_outstanding} abbreviate="M" decimals={1} />,
              term: "Outstanding",
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function BondPage(): ReactElement {
  const { cusip } = useParams({ from: "/bonds/$cusip" });
  const bond = useBond(cusip);
  const coupons = useCoupons(cusip);
  return (
    <Page
      title={`Bond ${cusip}`}
      eyebrow={bond.data?.data.issuer}
      meta={
        <>
          <CopyButton value={cusip} label="Copy the CUSIP" />
          {bond.data === undefined ? undefined : (
            <Badge variant="secondary">{bond.data.data.rating}</Badge>
          )}
        </>
      }
      breadcrumb={bond.data?.data.issuer}
      description="Its terms, its close and its coupons."
    >
      <ErrorAlert error={bond.error} />
      {bond.data === undefined ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <Figures bond={bond.data.data} />
          <Terms bond={bond.data.data} />
        </>
      )}
      <SectionHeader title="Coupon schedule" count={coupons.data?.data.length} />
      <ErrorAlert error={coupons.error} />
      {coupons.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <Table aria-label="Coupon schedule">
          <TableHeader>
            <TableRow>
              <TableHead>Accrues from</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>Status</TableHead>
              <TableHead variant="numeric">Rate</TableHead>
              <TableHead variant="numeric">Per 100</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(coupons.data?.data ?? []).map((row) => {
              const paid = row.payment_date <= businessDate;
              return (
                <TableRow key={row.payment_date}>
                  <TableCell>{row.accrual_start}</TableCell>
                  <TableCell>{row.payment_date}</TableCell>
                  <TableCell>
                    <Badge variant={paid ? "success" : "info"}>{paid ? "Paid" : "Due"}</Badge>
                  </TableCell>
                  <TableCell variant="numeric">
                    <Pct value={row.rate} decimals={3} />
                  </TableCell>
                  <TableCell variant="numeric">
                    <Num value={row.amount_per_100} decimals={4} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Page>
  );
}

export { BondPage };
