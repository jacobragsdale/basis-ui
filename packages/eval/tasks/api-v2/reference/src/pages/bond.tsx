/* A bond's terms and its price at the close, each number shown by the display format the API declares for it. */

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DescriptionList,
  ErrorAlert,
  Formatted,
  Page,
  Skeleton,
  useTelemetry,
} from "@basis/ui";
import { useParams } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { displayFormats, useGetBond } from "#api/client.ts";
import type { Bond } from "#api/client.ts";

const formats = displayFormats.Bond;

function Terms({ bond }: { readonly bond: Bond }): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{bond.issuer}</CardTitle>
      </CardHeader>
      <CardContent>
        <DescriptionList
          columns={3}
          items={[
            { description: bond.issuer, term: "Issuer" },
            {
              description: <Formatted value={bond.coupon_rate} format={formats.coupon_rate} />,
              term: "Coupon",
            },
            { description: <Formatted value={bond.price} format={formats.price} />, term: "Price" },
            {
              description: (
                <Formatted value={bond.par_outstanding} format={formats.par_outstanding} />
              ),
              term: "Par outstanding",
            },
            { description: bond.maturity, term: "Maturity" },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function BondPage(): ReactElement {
  const { cusip } = useParams({ from: "/bonds/$cusip" });
  const bond = useGetBond(cusip);
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "bond" });
  };
  return (
    <Page title={`Bond ${cusip}`} breadcrumb={cusip}>
      <ErrorAlert
        error={bond.error}
        onRetry={() => {
          bond.refetch().catch(report);
        }}
      />
      {bond.isPending ? <Skeleton className="h-32 w-full" /> : null}
      {bond.data === undefined ? null : <Terms bond={bond.data.data} />}
    </Page>
  );
}

export { BondPage };
