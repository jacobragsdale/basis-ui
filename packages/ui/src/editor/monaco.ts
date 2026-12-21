/* Selective Monaco ESM bootstrap: core editor API, 6 Monarch grammars, JSON language service, and two Vite workers. */

import { editor, languages, Uri } from "monaco-editor/editor/editor.api";
// oxlint-disable-next-line import/default -- Vite's ?worker query synthesizes a default Worker constructor export.
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
// oxlint-disable-next-line import/default -- Vite's ?worker query synthesizes a default Worker constructor export.
import JsonWorker from "monaco-editor/language/json/json.worker?worker";
import { jsonDefaults } from "monaco-editor/languages/features/json/register";

type MonacoEditorOptions = editor.IStandaloneEditorConstructionOptions;

interface JsonSchemaEntry {
  readonly uri: string;
  readonly fileMatch: string[];
  readonly schema?: Record<string, unknown>;
}

const DEFAULT_MONO_FONT = '"JetBrains Mono Variable", ui-monospace, monospace';

/** Citrix VDI editor defaults: no GPU animations, no minimap, automatic layout, Ink monospace font. */
const citrixEditorOptions: Readonly<MonacoEditorOptions> = {
  automaticLayout: true,
  cursorSmoothCaretAnimation: "off",
  folding: true,
  fontSize: 13,
  lineNumbers: "on",
  minimap: { enabled: false },
  padding: { bottom: 8, top: 8 },
  renderWhitespace: "none",
  scrollBeyondLastLine: false,
  smoothScrolling: false,
  tabSize: 2,
};

let monacoReady: Promise<void> | undefined;
let environmentConfigured = false;
const activeJsonSchemas = new Map<string, JsonSchemaEntry>();

/** Resolves Ink's `--font-mono` token from the document root, falling back to JetBrains Mono. */
function readInkMonoFont(): string {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return DEFAULT_MONO_FONT;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
  return value === "" ? DEFAULT_MONO_FONT : value;
}

/** Wires `self.MonacoEnvironment.getWorker` for `editor.worker` and `json.worker` only. */
function configureMonacoEnvironment(): void {
  if (environmentConfigured || typeof globalThis === "undefined") {
    return;
  }
  globalThis.MonacoEnvironment = {
    ...globalThis.MonacoEnvironment,
    getWorker: (_moduleId: string, label: string): Worker =>
      label === "json" ? new JsonWorker() : new EditorWorker(),
  };
  environmentConfigured = true;
}

/** Loads Monaco's editor features and the 6 grammars, once. A load that fails rejects, and the next call tries again. */
function ensureMonaco(): Promise<void> {
  configureMonacoEnvironment();
  monacoReady ??= Promise.all([
    import("monaco-editor/features/register.all"),
    import("monaco-editor/languages/definitions/markdown/register"),
    import("monaco-editor/languages/definitions/powershell/register"),
    import("monaco-editor/languages/definitions/python/register"),
    import("monaco-editor/languages/definitions/shell/register"),
    import("monaco-editor/languages/definitions/sql/register"),
    import("monaco-editor/languages/definitions/yaml/register"),
  ]).then(
    () => undefined,
    (error: unknown) => {
      monacoReady = undefined;
      throw error;
    },
  );
  return monacoReady;
}

function flushJsonSchemas(): void {
  jsonDefaults.setDiagnosticsOptions({
    allowComments: false,
    enableSchemaRequest: false,
    schemas: [...activeJsonSchemas.values()],
    validate: true,
  });
}

/** Registers a JSON Schema for a specific editor model URI without clobbering sibling editors. */
function registerJsonSchema(key: string, entry: JsonSchemaEntry): void {
  activeJsonSchemas.set(key, entry);
  flushJsonSchemas();
}

/** Removes a previously registered JSON Schema when its editor unmounts or changes language. */
function unregisterJsonSchema(key: string): void {
  if (activeJsonSchemas.delete(key)) {
    flushJsonSchemas();
  }
}

export {
  citrixEditorOptions,
  configureMonacoEnvironment,
  editor,
  ensureMonaco,
  jsonDefaults,
  languages,
  readInkMonoFont,
  registerJsonSchema,
  unregisterJsonSchema,
  Uri,
};
export type { JsonSchemaEntry, MonacoEditorOptions };
