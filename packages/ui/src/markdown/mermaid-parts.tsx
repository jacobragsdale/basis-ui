/* Presentation subcomponents for MermaidBlock: SVG DOM mount, toolbar, body area, fallback, and expand dialog. */

import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import { Button } from "#components/button.tsx";
import { CopyButton } from "#components/copy-button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "#components/dialog.tsx";
import { Skeleton } from "#components/skeleton.tsx";
import { Maximize2Icon } from "#vendor/lucide/maximize-2.tsx";

import { CodeView } from "./code-view.tsx";
import type { CachedTemplate } from "./mermaid-render.ts";
import { sanitizeMermaidSvg, stampSvgIds } from "./mermaid-sanitize.ts";

type MermaidRenderState =
  | { readonly kind: "idle" }
  | { readonly kind: "ready"; readonly template: CachedTemplate }
  | { readonly kind: "fallback"; readonly reason: string };

/** Applies accessible role and fallback label on a sanitized SVG root element. */
function applySvgAccessibility(fragment: DocumentFragment, label: string): void {
  const svgEl = fragment.querySelector("svg");
  if (svgEl === null) {
    return;
  }
  svgEl.setAttribute("role", "img");
  if (!svgEl.hasAttribute("aria-label") && !svgEl.hasAttribute("aria-labelledby")) {
    svgEl.setAttribute("aria-label", label);
  }
}

/** Mounts a sanitized, uniquely ID-prefixed SVG template into a container without innerHTML. */
function SvgMount({
  template,
  mountPrefix,
  label,
}: {
  readonly template: CachedTemplate;
  readonly mountPrefix: string;
  readonly label: string;
}): ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (host !== null) {
      const stamped = stampSvgIds(template.svg, template.renderId, mountPrefix);
      const fragment = sanitizeMermaidSvg(stamped);
      applySvgAccessibility(fragment, label);
      host.replaceChildren(fragment);
    }
  }, [label, mountPrefix, template]);

  return (
    <div
      ref={hostRef}
      className="flex justify-center overflow-hidden contain-paint [&_svg]:h-auto [&_svg]:max-w-full"
    />
  );
}

interface MermaidToolbarProps {
  readonly view: "diagram" | "source";
  readonly onView: (next: "diagram" | "source") => void;
  readonly canExpand: boolean;
  readonly onExpand: () => void;
  readonly code: string;
}

/** Header toolbar for a rendered Mermaid block: Diagram/Source toggle, Expand button, CopyButton. */
function MermaidToolbar(props: MermaidToolbarProps): ReactElement {
  const { canExpand, code, onExpand, onView, view } = props;
  const showDiagram = (): void => {
    onView("diagram");
  };
  const showSource = (): void => {
    onView("source");
  };
  return (
    <div className="flex items-center justify-between gap-2 border-b border-edge px-3 py-1.5">
      <span className="font-mono text-2xs text-muted-foreground">mermaid</span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant={view === "diagram" ? "secondary" : "ghost"}
          size="xs"
          onClick={showDiagram}
        >
          Diagram
        </Button>
        <Button
          type="button"
          variant={view === "source" ? "secondary" : "ghost"}
          size="xs"
          onClick={showSource}
        >
          Source
        </Button>
        {canExpand && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Expand diagram"
            onClick={onExpand}
          >
            <Maximize2Icon aria-hidden="true" />
          </Button>
        )}
        <CopyButton value={code} label="Copy Mermaid source" />
      </div>
    </div>
  );
}

/** Renders the body area of a Mermaid block (source view, size gate, diagram SVG, or loading skeleton). */
function MermaidBody({
  view,
  code,
  cleanedLength,
  approved,
  onApprove,
  state,
  inlineId,
}: {
  readonly view: "diagram" | "source";
  readonly code: string;
  readonly cleanedLength: number;
  readonly approved: boolean;
  readonly onApprove: () => void;
  readonly state: MermaidRenderState;
  readonly inlineId: string;
}): ReactElement {
  if (view === "source") {
    return (
      <div className="p-2">
        <CodeView code={code} lineNumbers={false} label="Mermaid diagram source" />
      </div>
    );
  }
  if (!approved) {
    return (
      <div className="flex items-center justify-between gap-3 p-4">
        <p className="text-sm text-muted-foreground">
          Large Mermaid diagram ({String(cleanedLength)} characters).
        </p>
        <Button type="button" variant="secondary" size="sm" onClick={onApprove}>
          Render diagram
        </Button>
      </div>
    );
  }
  if (state.kind === "ready") {
    return (
      <div className="p-4">
        <SvgMount template={state.template} mountPrefix={`mmd-${inlineId}`} label="Diagram" />
      </div>
    );
  }
  return (
    <div className="p-4">
      <Skeleton className="h-36 w-full" />
    </div>
  );
}

/** Renders the fallback source block with an optional quiet reason line. */
function MermaidFallback({
  code,
  note,
}: {
  readonly code: string;
  readonly note: string | undefined;
}): ReactElement {
  return (
    <div className="space-y-1.5">
      <CodeView code={code} lineNumbers={false} label="Mermaid diagram source" />
      {note !== undefined && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Full-width scrollable Dialog preview for a rendered Mermaid diagram. */
function MermaidExpandDialog({
  open,
  onOpenChange,
  template,
  dialogId,
}: {
  readonly open: boolean;
  readonly onOpenChange: (next: boolean) => void;
  readonly template: CachedTemplate;
  readonly dialogId: string;
}): ReactElement {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Diagram</DialogTitle>
        </DialogHeader>
        <figure
          aria-label="Expanded diagram"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable diagram region.
          tabIndex={0}
          className="m-0 max-h-screen overflow-auto p-2 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
        >
          <SvgMount template={template} mountPrefix={`mmd-${dialogId}`} label="Diagram" />
        </figure>
      </DialogContent>
    </Dialog>
  );
}

export { MermaidBody, MermaidExpandDialog, MermaidFallback, MermaidToolbar };
export type { MermaidRenderState };
