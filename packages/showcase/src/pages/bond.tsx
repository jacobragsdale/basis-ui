/* A bond: its figures in a strip, its terms in a description list, its identifiers to copy, its price at the close in
 * 32nds, and its coupon schedule as a table and as a timeline of what is paid and what is to come. */

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CopyButton,
  DataTable,
  DescriptionList,
  ErrorAlert,
  Formatted,
  MetricStrip,
  Page,
  Price32,
  SectionHeader,
  Skeleton,
  Timeline,
} from "@basis/ui";
import type { DataTableColumn, TimelineEvent } from "@basis/ui";
import { useParams } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { displayFormats, useBond, useCoupons } from "#api/client.ts";
import { businessDate } from "#data/business-date.ts";
import type { Bond, CouponRow } from "#api/client.ts";

const formats = displayFormats.Bond;

const couponColumns: readonly DataTableColumn<CouponRow>[] = [
  { header: "Accrues from", id: "accrual_start", value: (row) => row.accrual_start },
  { header: "Paid", id: "payment_date", value: (row) => row.payment_date },
  {
    format: displayFormats.CouponRow.rate,
    header: "Rate",
    id: "rate",
    value: (row) => row.rate,
    variant: "numeric",
  },
  {
    format: displayFormats.CouponRow.amount_per_100,
    header: "Per 100",
    id: "amount_per_100",
    value: (row) => row.amount_per_100,
    variant: "numeric",
  },
];

/** The bond's figures at the close, in a strip above its terms. */
function Figures({ bond }: { readonly bond: Bond }): ReactElement {
  return (
    <MetricStrip
      metrics={[
        { label: "Price", value: <Price32 value={bond.price} precision="quarters" /> },
        { label: "Yield", value: <Formatted value={bond.yield} format={formats.yield} /> },
        { label: "Spread", value: <Formatted value={bond.spread} format={formats.spread} /> },
        {
          label: "Duration",
          value: <Formatted value={bond.duration} format={formats.duration} />,
        },
        {
          label: "Outstanding",
          value: <Formatted value={bond.amount_outstanding} format={formats.amount_outstanding} />,
        },
      ]}
    />
  );
}

/** The coupons around the business date: the last paid and the next to come, each a step on the timeline. */
const shownCoupons = 6;

function couponEvents(rows: readonly CouponRow[]): readonly TimelineEvent[] {
  const byDate = rows.toSorted((left, right) =>
    left.payment_date.localeCompare(right.payment_date),
  );
  const next = byDate.findIndex((row) => row.payment_date > businessDate);
  const start = Math.max(0, (next === -1 ? byDate.length : next) - shownCoupons / 2);
  return byDate.slice(start, start + shownCoupons).map((row) => {
    const paid = row.payment_date <= businessDate;
    return {
      detail: (
        <>
          <Formatted value={row.amount_per_100} format={displayFormats.CouponRow.amount_per_100} />{" "}
          per 100, accrued from {row.accrual_start}
        </>
      ),
      event: paid ? "Coupon paid" : "Coupon due",
      key: row.payment_date,
      status: paid ? { label: "Paid", variant: "success" } : { label: "Due", variant: "info" },
      time: row.payment_date,
    };
  });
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
            {
              description: <Formatted value={bond.coupon_rate} format={formats.coupon_rate} />,
              term: "Coupon",
            },
            { description: `${String(bond.frequency)} a year, ${bond.day_count}`, term: "Pays" },
            { description: `${bond.issued} to ${bond.maturity}`, term: "Term" },
            { description: <Formatted value={bond.yield} format={formats.yield} />, term: "Yield" },
            {
              description: <Formatted value={bond.spread} format={formats.spread} />,
              term: "Spread",
            },
            {
              description: <Formatted value={bond.duration} format={formats.duration} />,
              term: "Duration",
            },
            {
              description: (
                <Formatted value={bond.amount_outstanding} format={formats.amount_outstanding} />
              ),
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
      {coupons.data === undefined ? undefined : (
        <section aria-label="Coupons around the close" className="flex flex-col gap-2">
          <SectionHeader title="Coupons around the close" level="h2" />
          <Card>
            <CardContent>
              <Timeline events={couponEvents(coupons.data.data)} />
            </CardContent>
          </Card>
        </section>
      )}
      <SectionHeader title="Coupon schedule" count={coupons.data?.data.length} />
      <DataTable
        columns={couponColumns}
        data={coupons.data?.data}
        error={coupons.error}
        getRowId={(row) => row.payment_date}
        label="Coupon schedule"
        loading={coupons.isPending}
      />
    </Page>
  );
}

export { BondPage };
