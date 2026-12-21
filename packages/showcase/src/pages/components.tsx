/* Components: one of each component a page is made of, with no data behind it, to look at after a change to
 * @basis/ui and to copy from. The routes' test opens it, which runs axe over every one. */

import { useState } from "react";
import type { ReactElement } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Bps,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  CopyButton,
  DatePicker,
  DateTime,
  DescriptionList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Input,
  Label,
  MetricStrip,
  Money,
  Num,
  Page,
  Pct,
  Price32,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Spinner,
  StatCard,
  StatusDot,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@basis/ui";
import { CodeView, Markdown } from "@basis/ui/markdown";

import { Orders } from "./components-orders.tsx";

const sampleMarkdown = `## Fixed Income Summary

Review **duration** and *convexity* across books.

- Treasury 10Y: \`99-16+\`
- Spread: +42 bps
`;

function ComponentsPage(): ReactElement {
  const [checked, setChecked] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [date, setDate] = useState<string | null>("2026-12-15");
  return (
    <Page
      title="Components"
      description="The components pages are made of, to look over in either mode and density, from the user menu."
    >
      <div className="max-w-5xl space-y-6">
        <section className="grid grid-cols-4 gap-4">
          <StatCard
            label="Total Par"
            value={<Money value={125_400_000} abbreviate="M" />}
            change={{ value: 0.018, label: "vs yesterday" }}
          />
          <StatCard
            label="Avg Spread"
            value={<Bps value={0.0042} />}
            change={{ as: "bps", rising: "loss", value: -0.0003 }}
          />
          <StatCard label="10Y Price" value={<Price32 value={99.515_625} />} />
          <StatCard
            label="Failed trades"
            value={<Num value={3} />}
            tone="destructive"
            link={<a href="#orders">Failed trades</a>}
          />
        </section>

        <MetricStrip
          metrics={[
            { label: "Yield", value: <Pct value={0.0435} /> },
            { label: "Count", value: <Num value={1420} /> },
            { label: "As of", value: <DateTime value="2026-12-13T16:00:00Z" /> },
          ]}
        />

        <Card>
          <CardHeader>
            <CardTitle>Controls &amp; Forms</CardTitle>
            <CardDescription>Inputs, toggles, badges, dialogs, and tabs.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button>Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">Delete</Button>
                <CopyButton value="US91282CRF04" label="Copy ISIN" />
                <Tooltip>
                  <TooltipTrigger render={<Button variant="outline" size="sm" />}>
                    Tip
                  </TooltipTrigger>
                  <TooltipContent>Tooltip details</TooltipContent>
                </Tooltip>
                <Dialog>
                  <DialogTrigger render={<Button variant="outline" size="sm" />}>
                    Open Dialog
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Confirm Action</DialogTitle>
                      <DialogDescription>Dialog body preview.</DialogDescription>
                    </DialogHeader>
                  </DialogContent>
                </Dialog>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge>Default</Badge>
                <Badge variant="neutral">Neutral</Badge>
                <Badge variant="success">Settled</Badge>
                <Badge variant="warning">Pending</Badge>
                <Badge variant="destructive">Failed</Badge>
                <StatusDot variant="success">Connected</StatusDot>
                <Spinner />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="ticker">Ticker</Label>
                  <Input id="ticker" defaultValue="UST 10Y" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settle">Settlement Date</Label>
                  <DatePicker id="settle" value={date} onValueChange={setDate} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="book">Book</Label>
                  <Select defaultValue="rates">
                    <SelectTrigger id="book">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rates">Rates</SelectItem>
                      <SelectItem value="credit">Credit</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Checkbox id="chk" checked={checked} onCheckedChange={setChecked} />
                  <Label htmlFor="chk">Checked</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="sw" checked={enabled} onCheckedChange={setEnabled} />
                  <Label htmlFor="sw">Enabled</Label>
                </div>
              </div>

              <Textarea aria-label="Notes" placeholder="Trade notes..." />
              <Progress value={64} aria-label="Upload progress" />
              <Skeleton className="h-4 w-48" />
            </div>
          </CardContent>
        </Card>

        <section id="orders">
          <Orders />
        </section>

        <Alert>
          <AlertTitle>Desk Notice</AlertTitle>
          <AlertDescription>All positions reconciled.</AlertDescription>
        </Alert>

        <Tabs defaultValue="table">
          <TabsList>
            <TabsTrigger value="table">Table</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="markdown">Markdown</TabsTrigger>
            <TabsTrigger value="empty">Empty</TabsTrigger>
          </TabsList>
          <TabsContent value="table">
            <div className="pt-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Security</TableHead>
                    <TableHead className="text-right">Par</TableHead>
                    <TableHead className="text-right">Yield</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>UST 4.25 2036</TableCell>
                    <TableCell className="text-right">
                      <Money value={10_000_000} abbreviate="M" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Pct value={0.0425} />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          <TabsContent value="details">
            <div className="pt-3">
              <DescriptionList
                items={[
                  { description: "US91282CRF04", term: "ISIN" },
                  { description: "US Rates", term: "Desk" },
                ]}
              />
            </div>
          </TabsContent>
          <TabsContent value="markdown">
            <div className="space-y-3 pt-3">
              <Markdown content={sampleMarkdown} />
              <CodeView code={'{"book": "rates", "par": 10000000}'} language="json" />
            </div>
          </TabsContent>
          <TabsContent value="empty">
            <div className="pt-3">
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No matching orders</EmptyTitle>
                  <EmptyDescription>Adjust filters to see orders.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </Page>
  );
}

export { ComponentsPage };
