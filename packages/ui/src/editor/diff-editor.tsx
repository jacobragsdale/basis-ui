/* DiffEditor: side-by-side Monaco diff viewer with Citrix VDI defaults and live Ink light/dark theme sync. */

import { cn } from "cn";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { ReactElement } from "react";

import { setModelValueSilently } from "./code-editor.tsx";
import type { EditorLanguage } from "./code-editor.tsx";
import { LoadFailure } from "./load-failure.tsx";
import { citrixEditorOptions, editor, ensureMonaco, readInkMonoFont, Uri } from "./monaco.ts";
import { getActiveInkThemeName, subscribeInkTheme } from "./theme.ts";
import type { InkThemeName } from "./theme.ts";

interface DiffEditorProps {
  readonly original: string;
  readonly modified: string;
  /** Called with the modified side as the user edits it. Without it, the diff is read-only. */
  readonly onChange?: ((modified: string) => void) | undefined;
  readonly language?: EditorLanguage | (string & {}) | undefined;
  readonly readOnly?: boolean | undefined;
  readonly renderSideBySide?: boolean | undefined;
  readonly height?: number | string | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

interface MountedDiffEditor {
  readonly diff: editor.IStandaloneDiffEditor;
  readonly originalModel: editor.ITextModel;
  readonly modifiedModel: editor.ITextModel;
  readonly dispose: () => void;
}

function formatHeight(height: number | string): string {
  return typeof height === "number" ? `${String(height)}px` : height;
}

function createMountedDiffEditor(
  host: HTMLElement,
  safeId: string,
  initial: {
    readonly language: string;
    readonly modified: string;
    readonly original: string;
    readonly readOnly: boolean;
    readonly renderSideBySide: boolean;
  },
  onEdit: (modified: string) => void,
  onTheme: (theme: InkThemeName) => void,
): MountedDiffEditor {
  const stopTheme = subscribeInkTheme(onTheme);
  const origUri = Uri.parse(`inmemory://basis-diff/${safeId}-original`);
  const modUri = Uri.parse(`inmemory://basis-diff/${safeId}-modified`);
  const originalModel =
    editor.getModel(origUri) ?? editor.createModel(initial.original, initial.language, origUri);
  const modifiedModel =
    editor.getModel(modUri) ?? editor.createModel(initial.modified, initial.language, modUri);
  originalModel.setValue(initial.original);
  modifiedModel.setValue(initial.modified);

  const diff = editor.createDiffEditor(host, {
    ...citrixEditorOptions,
    domReadOnly: initial.readOnly,
    fontFamily: readInkMonoFont(),
    originalEditable: false,
    readOnly: initial.readOnly,
    renderSideBySide: initial.renderSideBySide,
    theme: getActiveInkThemeName(),
  });
  diff.setModel({ modified: modifiedModel, original: originalModel });
  const editSub = modifiedModel.onDidChangeContent(() => {
    onEdit(modifiedModel.getValue());
  });

  return {
    diff,
    dispose: () => {
      editSub.dispose();
      stopTheme();
      diff.setModel(null);
      diff.dispose();
      originalModel.dispose();
      modifiedModel.dispose();
    },
    modifiedModel,
    originalModel,
  };
}

/** Two texts side by side with their differences marked, read-only unless it has `onChange`. */
function DiffEditor({
  original,
  modified,
  onChange,
  language = "plaintext",
  readOnly = false,
  renderSideBySide = true,
  height = 320,
  label,
  className,
}: DiffEditorProps): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef<MountedDiffEditor | null>(null);
  const syncingRef = useRef(false);
  const locked = readOnly || onChange === undefined;
  const initialRef = useRef({ language, modified, original, readOnly: locked, renderSideBySide });
  const onEdit = useEffectEvent((next: string): void => {
    if (!syncingRef.current) {
      onChange?.(next);
    }
  });

  const rawId = useId();
  const safeId = rawId.replaceAll(/[^a-zA-Z0-9_-]/gu, "");
  const [themeName, setThemeName] = useState<InkThemeName>(getActiveInkThemeName);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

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
      mountedRef.current = createMountedDiffEditor(
        hostRef.current,
        safeId,
        initialRef.current,
        (next) => {
          onEdit(next);
        },
        (next) => {
          if (!state.cancelled) {
            setThemeName(next);
          }
        },
      );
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
    };
  }, [failed, safeId]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const origModel = mountedRef.current?.originalModel;
    if (origModel !== undefined && origModel.getValue() !== original) {
      origModel.setValue(original);
    }
  }, [original, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const modModel = mountedRef.current?.modifiedModel;
    if (modModel !== undefined && modModel.getValue() !== modified) {
      setModelValueSilently(modModel, modified, syncingRef);
    }
  }, [modified, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const mounted = mountedRef.current;
    if (mounted === null) {
      return;
    }
    if (mounted.originalModel.getLanguageId() !== language) {
      editor.setModelLanguage(mounted.originalModel, language);
    }
    if (mounted.modifiedModel.getLanguageId() !== language) {
      editor.setModelLanguage(mounted.modifiedModel, language);
    }
  }, [language, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    mountedRef.current?.diff.updateOptions({
      domReadOnly: locked,
      readOnly: locked,
      renderSideBySide,
    });
  }, [locked, ready, renderSideBySide]);

  const resolvedHeight = formatHeight(height);

  return (
    <div
      data-slot="diff-editor"
      data-language={language}
      data-readonly={locked ? "true" : "false"}
      data-ready={ready ? "true" : "false"}
      data-theme={themeName}
      aria-label={label ?? `${language} diff editor`}
      className={cn(
        "flex flex-col overflow-hidden rounded-md border border-border bg-card",
        className,
      )}
    >
      {label !== undefined ? (
        <div className="flex h-(--control-sm-height) shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3">
          <span className="truncate font-mono text-2xs text-muted-foreground">{label}</span>
          <span className="font-mono text-2xs text-muted-foreground">{language}</span>
        </div>
      ) : null}
      {failed ? (
        <LoadFailure
          texts={[
            { name: "Original", text: original },
            { name: "Modified", text: modified },
          ]}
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

export { DiffEditor };
export type { DiffEditorProps };
