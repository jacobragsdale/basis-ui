/* The desk UI's first page: where to go for each desk's work. */

import {
  ButtonLink,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Page,
} from "@basis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

function HomePage(): ReactElement {
  return (
    <Page title="Home" description="The fixed-income desks' trades, bonds and positions.">
      <Card>
        <CardHeader>
          <CardTitle>Start here</CardTitle>
          <CardDescription>
            Prices are the close&apos;s, and every amount is in dollars.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <ButtonLink render={<Link to="/bonds" />} size="sm" variant="outline">
              Bonds
            </ButtonLink>
            <ButtonLink render={<Link to="/desks" />} size="sm" variant="outline">
              Desks
            </ButtonLink>
          </div>
        </CardContent>
      </Card>
    </Page>
  );
}

export { HomePage };
