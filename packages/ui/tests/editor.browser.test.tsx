/* Browser tests for @basis/ui/editor: CodeEditor, DiffEditor, MarkdownPreview, MarkdownEditor, Ink theme sync, and JSON
 * Schema wiring. What Markdown itself draws and refuses is in markdown.browser.test.tsx. */

import { cleanup, configure, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent as keyboard } from "vite-plus/test/browser";

import "#styles/styles.css";
import {
  CodeEditor,
  DiffEditor,
  INK_DARK_THEME,
  INK_LIGHT_THEME,
  jsonDefaults,
  MarkdownEditor,
  MarkdownPreview,
} from "#editor/index.ts";

/** Monaco's first load takes seconds on a loaded build agent, where Testing Library waits one. */
const monacoLoad = 10_000;
configure({ asyncUtilTimeout: monacoLoad });

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
});

const fakeMermaidLoader = async (): Promise<{
  readonly initialize: (config: Record<string, unknown>) => void;
  readonly render: (id: string, source: string) => Promise<{ readonly svg: string }>;
}> => ({
  initialize: () => undefined,
  render: async (_id, src) => ({
    svg: `<svg data-rendered="yes"><title>${src.trim()}</title></svg>`,
  }),
});

describe("CodeEditor (browser)", () => {
  test("mounts Monaco, reflects external value updates, respects readOnly, and syncs Ink dark mode", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container, rerender } = render(
      <CodeEditor
        value={'{\n  "desk": "rates"\n}'}
        onChange={onChange}
        language="json"
        jsonSchema={{
          schema: {
            properties: { desk: { type: "string" } },
            required: ["desk"],
            type: "object",
          },
          uri: "inmemory://test/desk.schema.json",
        }}
        height={240}
        label="desk.json"
      />,
    );

    const root = container.querySelector<HTMLElement>('[data-slot="code-editor"]');
    await waitFor(() => {
      expect(root?.dataset["ready"]).toBe("true");
    });

    // Monaco DOM mounted and initial text rendered
    expect(container.querySelector(".monaco-editor")).toBeTruthy();
    await waitFor(() => {
      expect(container.textContent).toContain('"desk"');
    });

    // JSON Schema wired into monaco jsonDefaults
    expect(
      jsonDefaults.diagnosticsOptions.schemas?.some(
        (schema) => schema.uri === "inmemory://test/desk.schema.json",
      ),
    ).toBe(true);

    // Light theme active initially, live dark-mode sync via `.dark` class
    expect(root?.dataset["theme"]).toBe(INK_LIGHT_THEME);
    document.documentElement.classList.add("dark");
    await waitFor(() => {
      expect(root?.dataset["theme"]).toBe(INK_DARK_THEME);
    });
    document.documentElement.classList.remove("dark");
    await waitFor(() => {
      expect(root?.dataset["theme"]).toBe(INK_LIGHT_THEME);
    });

    // External value update & readOnly enforcement
    rerender(
      <CodeEditor
        value={'{\n  "desk": "credit"\n}'}
        onChange={onChange}
        language="json"
        readOnly
        height={240}
        label="desk.json"
      />,
    );
    await waitFor(() => {
      expect(container.textContent).toContain('"credit"');
      expect(root?.dataset["readonly"]).toBe("true");
    });

    // Attempting to type into a read-only editor must not invoke onChange
    const editorSurface = container.querySelector<HTMLElement>(".view-lines");
    if (editorSurface !== null) {
      await user.click(editorSurface);
      await user.keyboard("blocked-edit");
    }
    expect(onChange).not.toHaveBeenCalled();
  });
});

/** The modified side of the one diff on the page, once it is ready. */
async function modifiedSide(container: HTMLElement): Promise<HTMLElement> {
  const root = container.querySelector<HTMLElement>('[data-slot="diff-editor"]');
  await waitFor(() => {
    expect(root?.dataset["ready"]).toBe("true");
    expect(container.querySelector(".modified .view-line")).not.toBeNull();
  });
  const side = container.querySelector<HTMLElement>(".modified .view-lines");
  expect(side).not.toBeNull();
  return side ?? container;
}

describe("DiffEditor (browser)", () => {
  test("is read-only without onChange, whatever readOnly says", async () => {
    const { container } = render(
      <DiffEditor original="limit 50" modified="limit 100" readOnly={false} />,
    );
    const side = await modifiedSide(container);
    await keyboard.click(side);
    await keyboard.keyboard("typed");
    expect(side.textContent).toMatch(/^limit.100$/u);
    expect(
      container.querySelector<HTMLElement>('[data-slot="diff-editor"]')?.dataset["readonly"],
    ).toBe("true");
  });

  test("gives onChange what the user types, and not what the app sets", async () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <DiffEditor original="limit 50" modified="limit 100" onChange={onChange} />,
    );
    const side = await modifiedSide(container);
    rerender(<DiffEditor original="limit 50" modified="limit 75" onChange={onChange} />);
    await waitFor(() => {
      expect(side.textContent).toMatch(/^limit.75$/u);
    });
    expect(onChange).not.toHaveBeenCalled();
    await keyboard.click(side);
    await keyboard.keyboard("{Control>}{End}{/Control}0");
    await waitFor(() => {
      expect(onChange.mock.calls).toStrictEqual([["limit 750"]]);
    });
  });

  test("renders original and modified content side by side", async () => {
    const { container } = render(
      <DiffEditor
        original={'{\n  "limit": 50000000\n}'}
        modified={'{\n  "limit": 100000000\n}'}
        language="json"
        height={240}
        label="limit-diff.json"
      />,
    );

    const root = container.querySelector<HTMLElement>('[data-slot="diff-editor"]');
    await waitFor(() => {
      expect(root?.dataset["ready"]).toBe("true");
    });
    expect(container.querySelector(".monaco-diff-editor")).toBeTruthy();
    await waitFor(() => {
      expect(container.textContent).toContain("50000000");
      expect(container.textContent).toContain("100000000");
    });
  });
});

describe("MarkdownPreview (browser)", () => {
  test("renders headings, tables, lists, task lists, callouts, and highlighted code blocks", () => {
    const content = [
      "# Desk Notes",
      "",
      "## Summary",
      "",
      "> [!NOTE]",
      "> Close snapshot runs at 16:30 ET.",
      "",
      "- Alpha item",
      "- Beta item",
      "",
      "- [x] Reconcile DV01",
      "- [ ] Sign off repo rates",
      "",
      "| Desk | DV01 |",
      "| --- | ---: |",
      "| Rates | 42,500 |",
      "",
      "```sql",
      "SELECT desk FROM positions;",
      "```",
    ].join("\n");

    const { container } = render(<MarkdownPreview content={content} />);
    expect(screen.getByRole("heading", { level: 1, name: "Desk Notes" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Summary" })).toBeTruthy();
    expect(container.querySelector("table")).toBeTruthy();
    expect(container.querySelector("th")?.textContent).toBe("Desk");
    expect(container.querySelector("td")?.textContent).toBe("Rates");

    const callout = container.querySelector('blockquote[data-callout="note"]');
    expect(callout).toBeTruthy();
    expect(callout?.textContent).toContain("Close snapshot runs at 16:30 ET.");

    const checkboxes = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]?.checked).toBe(true);
    expect(checkboxes[0]?.disabled).toBe(true);
    expect(checkboxes[1]?.checked).toBe(false);

    const copyBtn = container.querySelector<HTMLButtonElement>("[data-copy-code]");
    expect(copyBtn).toBeTruthy();
    expect(copyBtn?.getAttribute("aria-label")).toBe("Copy sql code");
    expect(container.querySelector("pre code")?.textContent).toContain("SELECT");
  });

  test("is as strict as Markdown with what a stranger wrote", () => {
    const { container } = render(
      <MarkdownPreview
        content={[
          "<style>h1{color:red}</style>",
          '<form><input type="password"></form>',
          '<div class="fixed inset-0" style="position:fixed">x</div>',
          '<img src="https://outside.invalid/a.png" alt="Badge" onerror="window.hacked = 1">',
          "[Bad](javascript:alert(1)) [Safe](https://contoso.example/docs)",
        ].join("\n\n")}
      />,
    );
    expect(
      container.querySelector("style, form, input, img, [style], .fixed, [onerror]"),
    ).toBeNull();
    expect(container.textContent).toContain("Badge");
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toStrictEqual([
      "https://contoso.example/docs",
    ]);
  });

  test("leaves figures and punctuation as they were typed", () => {
    const { container } = render(<MarkdownPreview content={'Moved +-5bp -- "wide" (c)...'} />);
    expect(container.textContent.trim()).toBe('Moved +-5bp -- "wide" (c)...');
  });

  test("renders mermaid fences via the optional diagrams loader", async () => {
    const { container } = render(
      <MarkdownPreview content={"```mermaid\ngraph LR\nA-->B\n```"} diagrams={fakeMermaidLoader} />,
    );
    await waitFor(() => {
      expect(container.querySelector('svg[data-rendered="yes"]')).toBeTruthy();
    });
  });
});

describe("MarkdownEditor (browser)", () => {
  test("switches cleanly between split, preview, and edit modes", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MarkdownEditor
        value={"# Runbook\n\n| Key | Value |\n| --- | --- |\n| Desk | Rates |"}
        defaultMode="split"
        height={320}
      />,
    );

    const root = container.querySelector<HTMLElement>('[data-slot="markdown-editor"]');
    expect(root?.dataset["mode"]).toBe("split");
    expect(container.querySelector('[data-slot="code-editor"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="markdown-preview"]')).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Runbook" })).toBeTruthy();

    await waitFor(() => {
      expect(
        container.querySelector<HTMLElement>('[data-slot="code-editor"]')?.dataset["ready"],
      ).toBe("true");
    });

    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(root?.dataset["mode"]).toBe("preview");
    expect(container.querySelector('[data-slot="code-editor"]')).toBeNull();
    expect(container.querySelector('[data-slot="markdown-preview"]')).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(root?.dataset["mode"]).toBe("edit");
    expect(container.querySelector('[data-slot="code-editor"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="markdown-preview"]')).toBeNull();

    await user.click(screen.getByRole("button", { name: "Split" }));
    expect(root?.dataset["mode"]).toBe("split");
    expect(container.querySelector('[data-slot="code-editor"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="markdown-preview"]')).toBeTruthy();
  });
});
