/* CodeEditor: lean Monaco-based code and JSON editor with Citrix VDI defaults, Ink theme sync, and JSON Schema support. */

import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement } from "react";

import { CopyButton } from "#components/copy-button.tsx";

import { LoadFailure } from "./load-failure.tsx";
import {
  citrixEditorOptions,
  editor,
  ensureMonaco,
  readInkMonoFont,
  registerJsonSchema,
  unregisterJsonSchema,
  Uri,
} from "./monaco.ts";
import { getActiveInkThemeName, subscribeInkTheme } from "./theme.ts";
import type { InkThemeName } from "./theme.ts";

type EditorLanguage =
  | "json"
  | "markdown"
  | "plaintext"
  | "powershell"
  | "python"
  | "shell"
  | "sql"
  | "yaml";

interface JsonSchemaConfig {
  readonly uri?: string | undefined;
  readonly schema: Readonly<Record<string, unknown>>;
}

type JsonSchemaInput = JsonSchemaConfig | Readonly<Record<string, unknown>> | string;

interface CodeEditorProps {
  readonly value: string;
  readonly onChange?: ((value: string) => void) | undefined;
  readonly language?: EditorLanguage | (string & {}) | undefined;
  readonly jsonSchema?: JsonSchemaInput | undefined;
  readonly readOnly?: boolean | undefined;
  readonly lineNumbers?: boolean | undefined;
  readonly wordWrap?: "off" | "on" | undefined;
  readonly height?: number | string | undefined;
  readonly chrome?: "bordered" | "flush" | undefined;
  readonly label?: string | undefined;
  readonly showCopy?: boolean | undefined;
  readonly onScrollFraction?: ((fraction: number) => void) | undefined;
  readonly className?: string | undefined;
}

const extensionByLanguage: Readonly<Record<string, string>> = {
  json: "json",
  markdown: "md",
  plaintext: "txt",
  powershell: "ps1",
  python: "py",
  shell: "sh",
  sql: "sql",
  yaml: "yaml",
};

function formatHeight(height: number | string): string {
  return typeof height === "number" ? `${String(height)}px` : height;
}

function isSchemaConfig(input: JsonSchemaInput): input is JsonSchemaConfig {
  return (
    typeof input === "object" &&
    input !== null &&
    "schema" in input &&
    typeof input.schema === "object" &&
    input.schema !== null &&
    !Array.isArray(input.schema)
  );
}

function setModelValueSilently(
  model: editor.ITextModel,
  value: string,
  syncing: { current: boolean },
): void {
  syncing.current = true;
  try {
    model.setValue(value);
  } finally {
    syncing.current = false;
  }
}

interface MountedCodeEditor {
  readonly instance: editor.IStandaloneCodeEditor;
  readonly model: editor.ITextModel;
  readonly uri: string;
  readonly dispose: () => void;
}

function createMountedCodeEditor(
  host: HTMLElement,
  safeId: string,
  initial: {
    readonly label: string | undefined;
    readonly language: string;
    readonly lineNumbers: boolean;
    readonly readOnly: boolean;
    readonly value: string;
    readonly wordWrap: "off" | "on";
  },
  callbacks: {
    readonly syncingRef: { current: boolean };
    readonly onChangeRef: { current: ((value: string) => void) | undefined };
    readonly onScrollRef: { current: ((fraction: number) => void) | undefined };
    readonly onTheme: (theme: InkThemeName) => void;
  },
): MountedCodeEditor {
  const stopTheme = subscribeInkTheme(callbacks.onTheme);
  const ext = extensionByLanguage[initial.language] ?? "txt";
  const uri = Uri.parse(`inmemory://basis-editor/${safeId}.${ext}`);
  const existing = editor.getModel(uri);
  const model = existing ?? editor.createModel(initial.value, initial.language, uri);
  if (existing !== null) {
    existing.setValue(initial.value);
    editor.setModelLanguage(existing, initial.language);
  }
  const instance = editor.create(host, {
    ...citrixEditorOptions,
    ariaLabel: initial.label ?? `${initial.language} code editor`,
    domReadOnly: initial.readOnly,
    fontFamily: readInkMonoFont(),
    lineNumbers: initial.lineNumbers ? "on" : "off",
    model,
    readOnly: initial.readOnly,
    theme: getActiveInkThemeName(),
    wordWrap: initial.wordWrap,
  });

  const changeSub = instance.onDidChangeModelContent(() => {
    if (!callbacks.syncingRef.current) {
      callbacks.onChangeRef.current?.(model.getValue());
    }
  });
  const scrollSub = instance.onDidScrollChange(() => {
    const cb = callbacks.onScrollRef.current;
    if (cb === undefined) {
      return;
    }
    const scrollHeight = instance.getScrollHeight();
    const clientHeight = instance.getLayoutInfo().height;
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    cb(maxScroll > 0 ? Math.min(1, Math.max(0, instance.getScrollTop() / maxScroll)) : 0);
  });

  return {
    dispose: () => {
      changeSub.dispose();
      scrollSub.dispose();
      stopTheme();
      instance.dispose();
      model.dispose();
    },
    instance,
    model,
    uri: uri.toString(),
  };
}

/** Lean Monaco code editor supporting Markdown, JSON (+ Schema), PowerShell, Python, SQL, YAML, and Shell. */
function CodeEditor({
  value,
  onChange,
  language = "plaintext",
  jsonSchema,
  readOnly = false,
  lineNumbers = true,
  wordWrap,
  height = 320,
  chrome = "bordered",
  label,
  showCopy = false,
  onScrollFraction,
  className,
}: CodeEditorProps): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef<MountedCodeEditor | null>(null);
  const syncingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onScrollRef = useRef(onScrollFraction);
  const initialRef = useRef({
    label,
    language,
    lineNumbers,
    readOnly,
    value,
    wordWrap: wordWrap ?? (language === "markdown" ? "on" : "off"),
  });

  const rawId = useId();
  const safeId = rawId.replaceAll(/[^a-zA-Z0-9_-]/gu, "");
  const [themeName, setThemeName] = useState<InkThemeName>(getActiveInkThemeName);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onScrollRef.current = onScrollFraction;
  }, [onScrollFraction]);

  useEffect(() => {
    if (failed) {
      return undefined;
    }
    const state = { cancelled: false };

    const mount = async (): Promise<void> => {
      await ensureMonaco();
      if (state.cancelled || hostRef.current === null) {
        return;
      }
      mountedRef.current = createMountedCodeEditor(hostRef.current, safeId, initialRef.current, {
        onChangeRef,
        onScrollRef,
        onTheme: (next) => {
          if (!state.cancelled) {
            setThemeName(next);
          }
        },
        syncingRef,
      });
      setReady(true);
    };

    mount().catch(() => {
      if (!state.cancelled) {
        setFailed(true);
      }
    });

    return () => {
      state.cancelled = true;
      mountedRef.current?.dispose();
      mountedRef.current = null;
      unregisterJsonSchema(safeId);
    };
  }, [failed, safeId]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const model = mountedRef.current?.model;
    if (model === undefined || model.getValue() === value) {
      return;
    }
    setModelValueSilently(model, value, syncingRef);
  }, [ready, value]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const model = mountedRef.current?.model;
    if (model !== undefined && model.getLanguageId() !== language) {
      editor.setModelLanguage(model, language);
    }
  }, [language, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const instance = mountedRef.current?.instance;
    if (instance === undefined) {
      return;
    }
    const resolvedWrap = wordWrap ?? (language === "markdown" ? "on" : "off");
    instance.updateOptions({
      ariaLabel: label ?? `${language} code editor`,
      domReadOnly: readOnly,
      lineNumbers: lineNumbers ? "on" : "off",
      readOnly,
      wordWrap: resolvedWrap,
    });
  }, [label, language, lineNumbers, readOnly, ready, wordWrap]);

  useEffect(() => {
    const modelUri = mountedRef.current?.uri;
    if (!ready || modelUri === undefined || language !== "json" || jsonSchema === undefined) {
      unregisterJsonSchema(safeId);
      return undefined;
    }
    if (typeof jsonSchema === "string") {
      registerJsonSchema(safeId, { fileMatch: [modelUri], uri: jsonSchema });
    } else if (isSchemaConfig(jsonSchema)) {
      registerJsonSchema(safeId, {
        fileMatch: [modelUri],
        schema: { ...jsonSchema.schema },
        uri: jsonSchema.uri ?? `inmemory://basis-schemas/${safeId}.schema.json`,
      });
    } else {
      registerJsonSchema(safeId, {
        fileMatch: [modelUri],
        schema: { ...jsonSchema },
        uri: `inmemory://basis-schemas/${safeId}.schema.json`,
      });
    }
    return () => {
      unregisterJsonSchema(safeId);
    };
  }, [jsonSchema, language, ready, safeId]);

  const showHeader = chrome !== "flush" && (label !== undefined || showCopy);
  const resolvedHeight = formatHeight(height);

  return (
    <div
      data-slot="code-editor"
      data-language={language}
      data-readonly={readOnly ? "true" : "false"}
      data-ready={ready ? "true" : "false"}
      data-theme={themeName}
      className={cn(
        "flex flex-col overflow-hidden bg-card",
        chrome === "bordered" && "rounded-md border border-border",
        className,
      )}
    >
      {showHeader ? (
        <div className="flex h-(--control-sm-height) shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3">
          <span className="truncate font-mono text-2xs text-muted-foreground">
            {label ?? language}
          </span>
          {showCopy ? (
            <CopyButton
              value={value}
              label={`Copy ${label ?? `${language} code`}`}
              text="Copy"
              variant="ghost"
              size="xs"
            />
          ) : null}
        </div>
      ) : null}
      {failed ? (
        <LoadFailure
          texts={[{ name: label ?? `${language} code`, text: value }]}
          height={resolvedHeight}
          onRetry={() => {
            setFailed(false);
          }}
        />
      ) : (
        <div
          ref={hostRef}
          className="h-(--editor-height) min-h-0 w-full"
          style={{ "--editor-height": resolvedHeight }}
        />
      )}
    </div>
  );
}

export { CodeEditor, setModelValueSilently };
export type { CodeEditorProps, EditorLanguage, JsonSchemaConfig, JsonSchemaInput };
