/* Every relative link in the repo's docs resolves: `docs/` and its pages, the Markdown files at the root, and each
 * package's README and CONTRIBUTING. A link names a file or folder that exists, and its `#anchor` a heading of the
 * Markdown file it names, as GitHub makes a heading's anchor. The design page was split into pages under
 * `docs/design/`, and this keeps a link to a moved section from pointing at nothing. */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

const root = fileURLToPath(new URL("../../..", import.meta.url));

/** The Markdown files the check reads, relative to the repo's root. */
function documents(): readonly string[] {
  const docs = readdirSync(path.join(root, "docs"), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md"))
    .map((name) => path.join("docs", name));
  const top = readdirSync(root).filter((name) => name.endsWith(".md"));
  const packages = readdirSync(path.join(root, "packages")).flatMap((name) =>
    ["README.md", "CONTRIBUTING.md"]
      .map((file) => path.join("packages", name, file))
      .filter((file) => existsSync(path.join(root, file))),
  );
  return [...top, ...docs, ...packages].toSorted();
}

/** The text without its fenced code blocks, whose lines are neither headings nor links. */
function unfenced(text: string): string {
  return text.replaceAll(/^(?<fence>```|~~~)[^\n]*\n[\s\S]*?^\k<fence>[^\n]*$/gmu, "");
}

/** The text without code, fenced or inline, so a link written as code is not read. */
function prose(text: string): string {
  return unfenced(text).replaceAll(/`[^`\n]*`/gu, "");
}

/** A heading's anchor as GitHub makes it: lower case, punctuation dropped, each space a hyphen. */
function slug(heading: string): string {
  return heading
    .replaceAll(/\[(?<text>[^\]]*)\]\([^)]*\)/gu, "$<text>")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replaceAll(/\s/gu, "-");
}

/** Every anchor a Markdown file's headings give, a repeated one numbered as GitHub numbers it. */
function anchors(file: string): ReadonlySet<string> {
  const seen = new Map<string, number>();
  const found = new Set<string>();
  for (const match of unfenced(readFileSync(file, "utf8")).matchAll(
    /^#{1,6}\s+(?<title>.+?)\s*#*$/gmu,
  )) {
    const base = slug(match.groups?.["title"] ?? "");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    found.add(count === 0 ? base : `${base}-${String(count)}`);
  }
  return found;
}

/** Why a relative link from a file does not resolve, or `undefined` when it does or is not relative. */
function problem(file: string, target: string): string | undefined {
  if (/^[a-z][a-z+.-]*:/u.test(target)) {
    return undefined;
  }
  const [linked = "", anchor] = target.split("#");
  const resolved =
    linked === "" ? file : path.resolve(path.dirname(file), decodeURIComponent(linked));
  if (!existsSync(resolved)) {
    return `${target}: no such file`;
  }
  if (anchor !== undefined && resolved.endsWith(".md") && !anchors(resolved).has(anchor)) {
    return `${target}: no heading with that anchor`;
  }
  return undefined;
}

/** Each relative link of a document that does not resolve, as `target: reason`. */
function brokenLinks(document: string): readonly string[] {
  const file = path.join(root, document);
  return [...prose(readFileSync(file, "utf8")).matchAll(/\]\((?<target>[^)\s]+)\)/gu)]
    .map((match) => problem(file, match.groups?.["target"] ?? ""))
    .filter((found) => found !== undefined);
}

describe("the docs' relative links", () => {
  test("reads the docs folder, the root's Markdown and the packages' READMEs", () => {
    expect(documents()).toEqual(
      expect.arrayContaining([
        "AGENTS.md",
        "README.md",
        "docs/design.md",
        "docs/decisions.md",
        "packages/ui/README.md",
      ]),
    );
  });

  test.each(documents())("%s links only to files and headings that exist", (document) => {
    expect(brokenLinks(document)).toStrictEqual([]);
  });

  test("makes a heading's anchor as GitHub does", () => {
    expect(slug("Parallax: @basis/parallax")).toBe("parallax-basisparallax");
    expect(slug("The toolchain, at its strictest")).toBe("the-toolchain-at-its-strictest");
    expect(slug("`vp run verify` and the [roadmap](roadmap.md)")).toBe(
      "vp-run-verify-and-the-roadmap",
    );
  });
});
