/* An app pins a version, so the version, the changelog's newest entry and Parallax's version, which ships inside the
 * package, move together. */

import { readFileSync } from "node:fs";

import { expect, test } from "vite-plus/test";
import { z } from "zod";

const manifestSchema = z.object({ version: z.string() });

function read(file: string): string {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}

function versionOf(manifest: string): string {
  return manifestSchema.parse(JSON.parse(read(manifest))).version;
}

const releases = [
  ...read("../CHANGELOG.md").matchAll(
    /^## (?<version>\d+\.\d+\.\d+) - (?<date>\d{4}-\d{2}-\d{2})$/gmu,
  ),
].map((match) => ({ date: match.groups?.["date"] ?? "", version: match.groups?.["version"] }));

test("the changelog's newest release is the version both packages have", () => {
  expect(releases[0]?.version).toBe(versionOf("../package.json"));
  expect(versionOf("../../parallax/package.json")).toBe(versionOf("../package.json"));
});

test("the changelog lists its releases newest first, once each", () => {
  const dates = releases.map(({ date }) => date);
  expect(dates).toStrictEqual(dates.toSorted().toReversed());
  expect(new Set(releases.map(({ version }) => version)).size).toBe(releases.length);
});
