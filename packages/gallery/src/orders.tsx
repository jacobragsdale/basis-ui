/* A list a user searches, narrows, sorts and picks from: the search box, a toggle group, filter chips and the table's
 * sortable heading and chosen row. */

import { useState } from "react";
import type { ReactElement } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FilterChip,
  Money,
  RelativeTime,
  SearchInput,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem,
} from "@basis/ui";
import type { SortDirection } from "@basis/ui";

const orders = [
  { changed: "2026-12-13T15:58:40Z", par: 10_000_000, security: "UST 4.25 2036", side: "buy" },
  { changed: "2026-12-13T14:12:05Z", par: 2_500_000, security: "UST 3.875 2029", side: "sell" },
  { changed: "2026-12-11T19:30:00Z", par: 25_000_000, security: "UST 4.625 2056", side: "buy" },
] as const;

function Orders(): ReactElement {
  const [query, setQuery] = useState("");
  const [side, setSide] = useState<"buy" | "sell" | null>(null);
  const [desks, setDesks] = useState<readonly string[]>(["Rates", "Credit"]);
  const [order, setOrder] = useState<SortDirection>("descending");
  const [chosen, setChosen] = useState<string>(orders[0].security);

  const shown = orders
    .filter((row) => row.security.toLowerCase().includes(query.toLowerCase()))
    .filter((row) => side === null || row.side === side)
    .toSorted((one, other) => (one.par - other.par) * (order === "ascending" ? 1 : -1));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Orders</CardTitle>
        <CardDescription>Search with /, sort by par, and choose a row.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              aria-label="Search orders"
              placeholder="Security"
              className="w-64"
              value={query}
              onValueChange={setQuery}
            />
            <ToggleGroup
              aria-label="Side"
              variant="outline"
              spacing={0}
              value={side}
              onValueChange={setSide}
            >
              <ToggleGroupItem value="buy">Buy</ToggleGroupItem>
              <ToggleGroupItem value="sell">Sell</ToggleGroupItem>
            </ToggleGroup>
            {desks.map((desk) => (
              <FilterChip
                key={desk}
                onRemove={() => {
                  setDesks(desks.filter((other) => other !== desk));
                }}
              >
                Desk: {desk}
              </FilterChip>
            ))}
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Security</TableHead>
                <TableHead variant="numeric" sorted={order} onSort={setOrder}>
                  Par
                </TableHead>
                <TableHead>Changed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map(({ changed, par, security }) => (
                <TableRow
                  key={security}
                  selected={security === chosen}
                  onSelect={() => {
                    setChosen(security);
                  }}
                >
                  <TableCell>{security}</TableCell>
                  <TableCell variant="numeric">
                    <Money value={par} abbreviate="M" />
                  </TableCell>
                  <TableCell>
                    <RelativeTime value={changed} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

export { Orders };
