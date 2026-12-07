/* Language name resolution for fenced code blocks and CodeView: maps file names and fence aliases onto the fixed set
 * of highlight.js grammars shipped in the lazy highlighter chunk. Unknown languages stay plain text. */

/** Canonical highlight.js grammar names shipped in the lazy highlighter chunk. */
const supportedLanguages = new Set([
  "bash",
  "csharp",
  "css",
  "diff",
  "dockerfile",
  "ini",
  "javascript",
  "json",
  "markdown",
  "python",
  "rust",
  "sql",
  "typescript",
  "xml",
  "yaml",
]);

/** Common fence and extension aliases onto the supported grammars. */
const aliases: Readonly<Record<string, string>> = {
  cjs: "javascript",
  cs: "csharp",
  "c#": "csharp",
  docker: "dockerfile",
  htm: "xml",
  html: "xml",
  js: "javascript",
  jsonc: "json",
  jsx: "javascript",
  md: "markdown",
  mdx: "markdown",
  mjs: "javascript",
  patch: "diff",
  ps1: "bash",
  py: "python",
  rs: "rust",
  scss: "css",
  sh: "bash",
  shell: "bash",
  svg: "xml",
  toml: "ini",
  ts: "typescript",
  tsx: "typescript",
  yml: "yaml",
  zsh: "bash",
};

/** Exact lower-case basenames that have no extension. */
const fileNames: Readonly<Record<string, string>> = {
  dockerfile: "dockerfile",
  jenkinsfile: "javascript",
};

/** Resolves a fence language string or extension to a supported grammar name, or `undefined` when plain. */
function normalizeLanguage(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const token = raw.trim().toLowerCase().split(/\s+/u)[0] ?? "";
  if (token === "") {
    return undefined;
  }
  const mapped = aliases[token] ?? token;
  return supportedLanguages.has(mapped) ? mapped : undefined;
}

/** Returns the supported highlight grammar name for a file path or name, or `undefined` for plain text.
 *
 * @use When passing a file path to CodeView or checking whether a file extension is syntax-highlighted.
 * @see CodeView
 */
function languageOf(filename: string): string | undefined {
  const base = (filename.split(/[\\/]/u).at(-1) ?? filename).toLowerCase();
  const exact = fileNames[base];
  if (exact !== undefined) {
    return exact;
  }
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return undefined;
  }
  return normalizeLanguage(base.slice(dot + 1));
}

export { languageOf, normalizeLanguage, supportedLanguages };
