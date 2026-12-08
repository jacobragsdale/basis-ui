// @vitest-environment happy-dom
import { CodeView, Markdown, languageOf, splitFrontmatter } from "#markdown/index.ts";
import { classifyImage, classifyLink, resolveArchivePath } from "#markdown/urls.ts";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

const sampleDoc = `---
name: sample-skill
version: 1.0.0
---
# Skill Guide

Intro with **bold**, *italic*, ~~strike~~, \`inline()\`, and <kbd>Cmd</kbd>+<kbd>K</kbd>.[^1]

<!-- hidden comment -->

> [!NOTE]
> Useful information.

> [!TIP]
> Helpful advice.

> [!IMPORTANT]
> Key requirement.

> [!WARNING]
> Urgent warning.

> [!CAUTION]
> High risk.

- [x] Done task
- [ ] Open task

| Name | Count |
| :--- | ---: |
| Alpha | 42 |

\`\`\`typescript
const answer = 42;
\`\`\`

\`\`\`diff
- old line
+ new line
\`\`\`

<details>
<summary>More info</summary>

Hidden detail paragraph.

</details>

[Archive doc](./guide/next.md#intro) and [Install](agent-plugins://install/contoso/demo) and [Bad](java\tscript:alert(1)).

![External tracker](https://tracker.example/pixel.png)
![Local diagram](assets/arch.png)

[^1]: Footnote detail text.
`;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("markdown helpers", () => {
  test("splitFrontmatter separates YAML frontmatter from body", () => {
    const split = splitFrontmatter("---\nname: demo\n---\n# Hi\n");
    expect(split.frontmatter).toBe("name: demo");
    expect(split.body).toBe("# Hi\n");
    expect(splitFrontmatter("# Plain").frontmatter).toBeUndefined();
  });

  test("languageOf maps filenames and extensions cleanly", () => {
    expect(languageOf("Dockerfile")).toBe("dockerfile");
    expect(languageOf("src/app.tsx")).toBe("typescript");
    expect(languageOf("config/settings.yml")).toBe("yaml");
    expect(languageOf("notes.unknown")).toBeUndefined();
  });

  test("resolveArchivePath clamps .. at archive root", () => {
    expect(resolveArchivePath("skills/pdf/SKILL.md", "../shared/ref.md")).toBe(
      "skills/shared/ref.md",
    );
    expect(resolveArchivePath("skills/pdf/SKILL.md", "../../../../../etc/passwd")).toBe(
      "etc/passwd",
    );
  });

  test("classifyLink blocks control-char javascript URLs and allows custom protocols", () => {
    expect(classifyLink("java\tscript:alert(1)", {})).toStrictEqual({ kind: "blocked" });
    expect(
      classifyLink("agent-plugins://install/contoso/demo", {
        protocols: ["http:", "https:", "agent-plugins:"],
      }),
    ).toStrictEqual({ href: "agent-plugins://install/contoso/demo", kind: "external" });
  });

  test("classifyImage blocks external URLs by default and allows safe raster data URLs", () => {
    expect(classifyImage("https://evil.example/a.png", { externalImages: "block" })).toStrictEqual({
      href: "https://evil.example/a.png",
      kind: "blocked-external",
    });
    expect(
      classifyImage("data:image/png;base64,iVBORw0KGgo=", { externalImages: "block" }).kind,
    ).toBe("data");
    expect(
      classifyImage("data:image/svg+xml;base64,PHN2Zz4=", { externalImages: "block" }),
    ).toStrictEqual({ kind: "blocked" });
  });
});

describe("CodeView", () => {
  test("renders single-column line numbers, language pill, and skips highlighting past cap", () => {
    render(<CodeView code={"const a = 1;\nconst b = 2;"} filename="demo.ts" />);
    expect(screen.getByRole("figure", { name: "Source code of demo.ts" })).toBeTruthy();
    expect(screen.getByText("typescript · 2 lines")).toBeTruthy();

    const huge = Array.from({ length: 2005 }, (_item, index) => `line ${String(index)}`).join("\n");
    render(<CodeView code={huge} language="typescript" />);
    expect(screen.getByText(/Syntax highlighting skipped/u)).toBeTruthy();
  });
});

describe("Markdown", () => {
  test("renders GFM, alerts with role=note, raw HTML allowlist, links, and blocked external images", async () => {
    const user = userEvent.setup();
    const opened: string[] = [];
    const blob = new Blob(["pngbytes"], { type: "image/png" });
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-arch");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {
      // No-op in happy-dom test.
    });

    render(
      <Markdown
        content={sampleDoc}
        basePath="skills/demo/SKILL.md"
        anchors
        headingStart="h2"
        linkProtocols={["http:", "https:", "mailto:", "agent-plugins:"]}
        onOpenPath={(path, fragment) => {
          opened.push(`${path}#${fragment ?? ""}`);
        }}
        loadImage={async () => Promise.resolve(blob)}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: /Skill Guide/u })).toBeTruthy();
    expect(screen.queryByText("hidden comment")).toBeNull();
    expect(screen.getAllByRole("note").length).toBe(5);
    expect(screen.getByText("Cmd")).toBeTruthy();
    expect(screen.getByText("Done:")).toBeTruthy();
    expect(screen.getByText("To do:")).toBeTruthy();
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.getByText("More info")).toBeTruthy();
    expect(screen.getByText("Footnote detail text.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Archive doc" }));
    expect(opened).toStrictEqual(["skills/demo/guide/next.md#intro"]);

    expect(screen.getByRole("link", { name: "Install" }).getAttribute("href")).toBe(
      "agent-plugins://install/contoso/demo",
    );
    expect(screen.queryByRole("link", { name: "Bad" })).toBeNull();
    expect(screen.getByRole("link", { name: "External tracker" }).getAttribute("href")).toBe(
      "https://tracker.example/pixel.png",
    );

    await waitFor(() => {
      expect(createUrl).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("img", { name: "Local diagram" }).getAttribute("src")).toBe(
      "blob:mock-arch",
    );
  });

  test("falls back to source for mermaid blocks when layout is unavailable in happy-dom", () => {
    render(
      <Markdown
        content={"```mermaid\nflowchart LR\n  A --> B\n```"}
        diagrams={async () => Promise.resolve({})}
      />,
    );
    expect(screen.getByRole("figure", { name: "Mermaid diagram source" })).toBeTruthy();
  });
});
