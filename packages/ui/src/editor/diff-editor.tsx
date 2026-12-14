/* DiffEditor: side-by-side Monaco diff viewer with Citrix VDI defaults and live Ink light/dark theme sync. */

import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement } from "react";

import type { EditorLanguage } from "./code-editor.tsx";
import { citrixEditorOptions, editor, ensureMonaco, readInkMonoFont, Uri } from "./monaco.ts";
import { getActiveInkThemeName, subscribeInkTheme } from "./theme.ts";
import type { InkThemeName } from "./theme.ts";

interface DiffEditorProps {
  readonly original: string;
  readonly modified: string;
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

  return {
    diff,
    dispose: () => {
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

/** Side-by-side Monaco diff editor synchronized to Ink's light and dark themes. */
function DiffEditor({
  original,
  modified,
  language = "plaintext",
  readOnly = true,
  renderSideBySide = true,
  height = 320,
  label,
  className,
}: DiffEditorProps): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef<MountedDiffEditor | null>(null);
  const initialRef = useRef({ language, modified, original, readOnly, renderSideBySide });

  const rawId = useId();
  const safeId = rawId.replaceAll(/[^a-zA-Z0-9_-]/gu, "");
  const [themeName, setThemeName] = useState<InkThemeName>(getActiveInkThemeName);
  const [ready, setReady] = useState(false);

  useEffect(() => {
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
          if (!state.cancelled) {
            setThemeName(next);
          }
        },
      );
      setReady(true);
    };

    void mount();

    return () => {
      state.cancelled = true;
      mountedRef.current?.dispose();
      mountedRef.current = null;
    };
  }, [safeId]);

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
      modModel.setValue(modified);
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
      domReadOnly: readOnly,
      readOnly,
      renderSideBySide,
    });
  }, [readOnly, ready, renderSideBySide]);

  const resolvedHeight = formatHeight(height);

  return (
    <div
      data-slot="diff-editor"
      data-language={language}
      data-readonly={readOnly ? "true" : "false"}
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
      <div
        ref={hostRef}
        className="h-(--editor-height) min-h-0 w-full"
        style={{ "--editor-height": resolvedHeight }}
      />
    </div>
  );
}

export { DiffEditor };
export type { DiffEditorProps };
