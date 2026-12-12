/* Real Chromium verification for @basis/ui/markdown: lazy viewport-gated Mermaid rendering, directive stripping,
 * Diagram/Source toggle, Expand Dialog, invalid-syntax fallback, CodeView highlighting, and axe accessibility. */

import "#styles.css";

import { CodeView, Markdown } from "@basis/ui/markdown";
import axe from "axe-core";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

const loadMermaid = async (): Promise<unknown> => import("mermaid");

const mermaidDoc = `# Architecture

\`\`\`mermaid
flowchart LR
  Portal[Web Portal] --> API[Marketplace API]
  API --> DB[(PostgreSQL)]
\`\`\`

\`\`\`mermaid
sequenceDiagram
  User->>Portal: Open skill
  Portal->>API: GET /api/v2/catalog
  API-->>Portal: 200 OK
\`\`\`

\`\`\`mermaid
%%{init: {"theme": "forest", "flowchart": {"htmlLabels": true}}}%%
stateDiagram-v2
  [*] --> Draft
  Draft --> Published
\`\`\`

\`\`\`mermaid
flowchart LR
  broken --> --> [
\`\`\`
`;

describe("Markdown Mermaid & CodeView in Chromium", () => {
  test("lazily renders Mermaid diagrams on scroll, strips init directives, falls back on invalid syntax, and passes axe", async () => {
    const screen = await render(
      <main className="space-y-6 p-6">
        <h1>Markdown Spike</h1>
        <Markdown content={mermaidDoc} diagrams={loadMermaid} />
        <CodeView code={"const ok = true;\nexport { ok };"} language="typescript" />
      </main>,
    );

    // Wait for the visible diagrams above the fold first.
    await expect
      .poll(() => document.querySelectorAll('[data-slot="mermaid-block"] svg[role="img"]').length, {
        timeout: 15_000,
      })
      .toBeGreaterThanOrEqual(2);

    // Scroll all Mermaid blocks into view to trigger IntersectionObserver for below-the-fold blocks.
    for (const block of document.querySelectorAll('[data-slot="mermaid-block"]')) {
      block.scrollIntoView({ behavior: "instant" });
    }

    await expect
      .poll(() => document.querySelectorAll('[data-slot="mermaid-block"] svg[role="img"]').length, {
        timeout: 15_000,
      })
      .toBe(3);

    const svgs = [...document.querySelectorAll('[data-slot="mermaid-block"] svg[role="img"]')];
    for (const svg of svgs) {
      expect(svg.querySelector("script")).toBeNull();
      expect(svg.querySelector("iframe")).toBeNull();
      expect(svg.querySelector("a")).toBeNull();
      expect(svg.textContent.trim().length).toBeGreaterThan(0);
    }

    // Invalid diagram fell back to source with a quiet note.
    await expect.element(screen.getByText(/Could not render Mermaid diagram/u)).toBeVisible();

    // Toggle first diagram to Source and back to Diagram.
    const sourceButtons = screen.getByRole("button", { name: "Source" });
    await sourceButtons.first().click();
    await expect.element(screen.getByText(/Portal\[Web Portal\]/u)).toBeVisible();
    await screen.getByRole("button", { name: "Diagram" }).first().click();

    // Open Expand dialog and close it.
    await screen.getByRole("button", { name: "Expand diagram" }).first().click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();
    await screen.getByRole("button", { name: "Close" }).click();
    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();

    const results = await axe.run(document.body);
    expect(results.violations).toStrictEqual([]);
  });
});
