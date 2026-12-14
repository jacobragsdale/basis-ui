/* MarkdownEditor: Monaco Markdown editor paired with VS Code-style MarkdownPreview, mode switcher, and split scroll sync. */

import { cn } from "cn";
import { useRef, useState } from "react";
import type { ReactElement } from "react";

import { Button } from "#components/button.tsx";
import { CopyButton } from "#components/copy-button.tsx";
import type { MermaidLoader } from "#markdown/markdown.tsx";
import { Columns3Icon } from "#vendor/lucide/columns-3.tsx";
import { EyeIcon } from "#vendor/lucide/eye.tsx";
import { PencilIcon } from "#vendor/lucide/pencil.tsx";

import { CodeEditor } from "./code-editor.tsx";
import { MarkdownPreview } from "./markdown-preview.tsx";

type MarkdownEditorMode = "edit" | "preview" | "split";

interface MarkdownEditorProps {
  readonly value: string;
  readonly onChange?: ((value: string) => void) | undefined;
  readonly mode?: MarkdownEditorMode | undefined;
  readonly defaultMode?: MarkdownEditorMode | undefined;
  readonly onModeChange?: ((mode: MarkdownEditorMode) => void) | undefined;
  readonly readOnly?: boolean | undefined;
  readonly scrollSync?: boolean | undefined;
  readonly diagrams?: MermaidLoader | undefined;
  readonly height?: number | string | undefined;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

const modes: readonly { readonly id: MarkdownEditorMode; readonly label: string }[] = [
  { id: "edit", label: "Edit" },
  { id: "split", label: "Split" },
  { id: "preview", label: "Preview" },
];

function ModeIcon({ id }: { readonly id: MarkdownEditorMode }): ReactElement {
  if (id === "edit") {
    return <PencilIcon aria-hidden="true" data-icon="inline-start" />;
  }
  if (id === "split") {
    return <Columns3Icon aria-hidden="true" data-icon="inline-start" />;
  }
  return <EyeIcon aria-hidden="true" data-icon="inline-start" />;
}

function formatHeight(height: number | string): string {
  return typeof height === "number" ? `${String(height)}px` : height;
}

/** Pairs Monaco (`language="markdown"`) with `<MarkdownPreview>` and an Edit / Split / Preview toolbar. */
function MarkdownEditor({
  value,
  onChange,
  mode,
  defaultMode = "split",
  onModeChange,
  readOnly = false,
  scrollSync = true,
  diagrams,
  height = 460,
  label = "Markdown",
  className,
}: MarkdownEditorProps): ReactElement {
  const [uncontrolledMode, setUncontrolledMode] = useState<MarkdownEditorMode>(defaultMode);
  const previewPaneRef = useRef<HTMLDivElement>(null);
  const activeMode = mode ?? uncontrolledMode;

  const selectMode = (next: MarkdownEditorMode): void => {
    if (mode === undefined) {
      setUncontrolledMode(next);
    }
    onModeChange?.(next);
  };

  const handleScrollFraction = (fraction: number): void => {
    if (!scrollSync || activeMode !== "split") {
      return;
    }
    const pane = previewPaneRef.current;
    if (pane === null) {
      return;
    }
    const maxScroll = Math.max(0, pane.scrollHeight - pane.clientHeight);
    pane.scrollTop = Math.trunc(fraction * maxScroll);
  };

  const resolvedHeight = formatHeight(height);

  return (
    <div
      data-slot="markdown-editor"
      data-mode={activeMode}
      className={cn(
        "flex flex-col overflow-hidden rounded-md border border-border bg-card",
        className,
      )}
    >
      <div className="flex h-(--control-md-height) shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-2">
        <fieldset
          aria-label={`${label} view mode`}
          className="m-0 flex items-center gap-1 border-0 p-0"
        >
          {modes.map((item) => (
            <Button
              key={item.id}
              type="button"
              size="xs"
              variant={activeMode === item.id ? "secondary" : "ghost"}
              aria-pressed={activeMode === item.id}
              onClick={() => {
                selectMode(item.id);
              }}
            >
              <ModeIcon id={item.id} />
              {item.label}
            </Button>
          ))}
        </fieldset>
        <div className="flex items-center gap-2">
          <span className="font-mono text-2xs text-muted-foreground">{label}</span>
          <CopyButton value={value} label={`Copy ${label}`} text="Copy" variant="ghost" size="xs" />
        </div>
      </div>

      <div
        className={cn(
          "h-(--editor-height) min-h-0",
          activeMode === "split" ? "grid grid-cols-2 divide-x divide-border" : "flex flex-col",
        )}
        style={{ "--editor-height": resolvedHeight }}
      >
        {activeMode === "edit" || activeMode === "split" ? (
          <CodeEditor
            value={value}
            onChange={onChange}
            language="markdown"
            readOnly={readOnly}
            wordWrap="on"
            height="100%"
            chrome="flush"
            label={`${label} source`}
            onScrollFraction={
              scrollSync && activeMode === "split" ? handleScrollFraction : undefined
            }
            className="h-full"
          />
        ) : null}
        {activeMode === "preview" || activeMode === "split" ? (
          <div
            ref={previewPaneRef}
            data-slot="markdown-editor-preview"
            className="h-full min-h-0 overflow-y-auto bg-card"
          >
            <MarkdownPreview content={value} diagrams={diagrams} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export { MarkdownEditor };
export type { MarkdownEditorMode, MarkdownEditorProps };
