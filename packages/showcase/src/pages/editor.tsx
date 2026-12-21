/* Editor & Notes demo page: exercises MarkdownEditor, CodeEditor (JSON + Schema, PowerShell, Python), and DiffEditor. */

import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Page,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@basis/ui";
import { CodeEditor, DiffEditor, MarkdownEditor } from "@basis/ui/editor";
import { useState } from "react";
import type { ReactElement } from "react";

const INITIAL_MARKDOWN = `# Rates Desk Close Runbook

> [!NOTE]
> All intraday positions reconcile against the firm's close snapshot at **16:30 ET**.

## Pre-Close Checklist

- [x] Verify Atlas Corp (\`ATL000A02\`) coupon roll
- [x] Confirm DV01 bucket exposure within desk limits
- [ ] Sign off on overnight repo funding rates

## Key Exposure Buckets

| Bucket | DV01 (USD) | Limit (USD) | Status |
| --- | ---: | ---: | --- |
| 2Y–5Y | 42,500 | 75,000 | Within limit |
| 5Y–10Y | 68,200 | 100,000 | Within limit |
| 10Y–30Y | 31,900 | 60,000 | Within limit |

> [!WARNING]
> Any single-ticket face above **100M USD** requires secondary desk approval before close.

\`\`\`sql
SELECT desk, SUM(dv01_usd) AS net_dv01
FROM positions_close
WHERE as_of_date = '2026-10-30'
GROUP BY desk
ORDER BY net_dv01 DESC;
\`\`\`
`;

const RISK_LIMIT_SCHEMA = {
  additionalProperties: false,
  properties: {
    allowedRatings: {
      description: "Credit ratings eligible for automatic desk booking.",
      items: { enum: ["AAA", "AA", "A", "BBB"], type: "string" },
      type: "array",
    },
    desk: {
      description: "Desk identifier within the firm.",
      type: "string",
    },
    maxSingleTradeUsd: {
      description: "Maximum notional for a single ticket without dual approval.",
      maximum: 250_000_000,
      minimum: 1_000_000,
      type: "number",
    },
    requireDualApproval: {
      description: "Whether tickets above threshold require a second signer.",
      type: "boolean",
    },
  },
  required: ["desk", "maxSingleTradeUsd", "allowedRatings", "requireDualApproval"],
  type: "object",
} as const;

const INITIAL_JSON = `{
  "desk": "rates-us",
  "maxSingleTradeUsd": 100000000,
  "allowedRatings": ["AAA", "AA", "A"],
  "requireDualApproval": true
}
`;

const ORIGINAL_CONFIG = `{
  "desk": "rates-us",
  "maxSingleTradeUsd": 75000000,
  "allowedRatings": ["AAA", "AA"],
  "requireDualApproval": false
}
`;

const POWERSHELL_SCRIPT = `# Export close blotter snapshot for the firm's rates desk
param(
  [string]$AsOfDate = "2026-10-30",
  [string]$OutputDir = "C:\\Temp\\close"
)

$ErrorActionPreference = "Stop"
$snapshot = Join-Path $OutputDir "blotter-$AsOfDate.csv"
Write-Host "Exporting rates blotter for $AsOfDate -> $snapshot"
`;

const PYTHON_SCRIPT = `"""Compute weighted-average yield and DV01 summary for a fixed-income slice."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Holding:
    cusip: str
    face_usd: float
    yield_pct: float
    dv01_usd: float


def summarize(holdings: list[Holding]) -> dict[str, float]:
    total_face = sum(h.face_usd for h in holdings)
    weighted_yield = sum(h.face_usd * h.yield_pct for h in holdings) / total_face
    return {"total_face": total_face, "weighted_yield": weighted_yield, "net_dv01": sum(h.dv01_usd for h in holdings)}
`;

type ScriptTab = "json" | "powershell" | "python";

function EditorPage(): ReactElement {
  const [markdown, setMarkdown] = useState(INITIAL_MARKDOWN);
  const [jsonText, setJsonText] = useState(INITIAL_JSON);
  const [scriptTab, setScriptTab] = useState<ScriptTab>("json");
  const [readOnly, setReadOnly] = useState(false);

  return (
    <Page
      title="Notes & Editor"
      eyebrow="Tools"
      meta={<Badge variant="secondary">@basis/ui/editor</Badge>}
      description="Lean Monaco code, JSON Schema, diff, and VS Code-style Markdown preview tuned for Citrix desktops."
    >
      <Tabs defaultValue="notes">
        <div className="flex items-center justify-between gap-4">
          <TabsList>
            <TabsTrigger value="notes">Markdown notes</TabsTrigger>
            <TabsTrigger value="code">JSON &amp; scripts</TabsTrigger>
            <TabsTrigger value="diff">Config diff</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch id="editor-read-only" checked={readOnly} onCheckedChange={setReadOnly} />
            <label htmlFor="editor-read-only">Read-only</label>
          </div>
        </div>

        <TabsContent value="notes" className="mt-4">
          <MarkdownEditor
            value={markdown}
            onChange={setMarkdown}
            defaultMode="split"
            readOnly={readOnly}
            height={520}
            label="Desk runbook"
          />
        </TabsContent>

        <TabsContent value="code" className="mt-4">
          <Card size="sm">
            <CardHeader variant="band">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>
                  {scriptTab === "json"
                    ? "Risk limits (JSON Schema validated)"
                    : scriptTab === "powershell"
                      ? "Close export (PowerShell)"
                      : "Analytics helper (Python)"}
                </CardTitle>
                <Tabs
                  value={scriptTab}
                  onValueChange={(next) => {
                    if (next === "json" || next === "powershell" || next === "python") {
                      setScriptTab(next);
                    }
                  }}
                >
                  <TabsList>
                    <TabsTrigger value="json">JSON</TabsTrigger>
                    <TabsTrigger value="powershell">PowerShell</TabsTrigger>
                    <TabsTrigger value="python">Python</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </CardHeader>
            <CardContent>
              {scriptTab === "json" ? (
                <CodeEditor
                  value={jsonText}
                  onChange={setJsonText}
                  language="json"
                  jsonSchema={{
                    schema: RISK_LIMIT_SCHEMA,
                    uri: "inmemory://contoso/risk-limits.schema.json",
                  }}
                  readOnly={readOnly}
                  height={420}
                  chrome="flush"
                  showCopy
                  label="risk-limits.json"
                />
              ) : scriptTab === "powershell" ? (
                <CodeEditor
                  value={POWERSHELL_SCRIPT}
                  language="powershell"
                  readOnly={readOnly}
                  height={420}
                  chrome="flush"
                  showCopy
                  label="export-blotter.ps1"
                />
              ) : (
                <CodeEditor
                  value={PYTHON_SCRIPT}
                  language="python"
                  readOnly={readOnly}
                  height={420}
                  chrome="flush"
                  showCopy
                  label="summarize_book.py"
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="diff" className="mt-4">
          <DiffEditor
            original={ORIGINAL_CONFIG}
            modified={jsonText}
            language="json"
            readOnly
            height={440}
            label="risk-limits.json (previous vs current)"
          />
        </TabsContent>
      </Tabs>
    </Page>
  );
}

export { EditorPage };
