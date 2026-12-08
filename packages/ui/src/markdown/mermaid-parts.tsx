/* Presentation subcomponents for MermaidBlock: SVG DOM mount, toolbar, body area, fallback, and expand dialog. */

import { cn } from "cn";
import { useEffect, useRef } from "react";
import type { ReactElement } from "react";

import { Button } from "#components/button.tsx";
import { CopyButton } from "#components/copy-button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "#components/dialog.tsx";
import { Skeleton } from "#components/skeleton.tsx";
import { ToggleGroup, ToggleGroupItem } from "#components/toggle-group.tsx";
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
  expanded = false,
  template,
  mountPrefix,
  label,
}: {
  readonly expanded?: boolean | undefined;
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
      className={cn(
        "flex justify-center overflow-hidden contain-paint [&_svg]:h-auto",
        expanded ? "[&_svg]:w-full [&_svg]:max-w-none" : "[&_svg]:max-w-full",
      )}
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
  return (
    <div className="flex min-h-(--control-sm-height) flex-wrap items-center justify-between gap-2 border-b border-edge px-3 py-1">
      <span className="font-mono text-2xs text-muted-foreground select-none">mermaid</span>
      <div className="flex items-center gap-1">
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          value={[view]}
          onValueChange={(next) => {
            const [first] = next;
            if (first === "diagram" || first === "source") {
              onView(first);
            }
          }}
          aria-label="Diagram view"
        >
          <ToggleGroupItem value="diagram">Diagram</ToggleGroupItem>
          <ToggleGroupItem value="source">Source</ToggleGroupItem>
        </ToggleGroup>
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
        <CopyButton
          value={code}
          label="Copy Mermaid source"
          text="Copy"
          variant="ghost"
          size="xs"
        />
      </div>
    </div>
  );
}

interface MermaidBodyProps {
  readonly view: "diagram" | "source";
  readonly code: string;
  readonly cleanedLength: number;
  readonly approved: boolean;
  readonly onApprove: () => void;
  readonly state: MermaidRenderState;
  readonly inlineId: string;
}

/** Renders the body area of a Mermaid block (source view, size gate, diagram SVG, or loading skeleton). */
function MermaidBody(props: MermaidBodyProps): ReactElement {
  const { approved, cleanedLength, code, inlineId, onApprove, state, view } = props;
  if (view === "source") {
    return (
      <CodeView code={code} lineNumbers={false} chrome="flush" label="Mermaid diagram source" />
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
      <DialogContent size="fill">
        <DialogHeader>
          <DialogTitle>Diagram</DialogTitle>
        </DialogHeader>
        <figure
          aria-label="Expanded diagram"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable diagram region.
          tabIndex={0}
          className="m-0 min-h-0 flex-1 overflow-auto p-2 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
        >
          <SvgMount expanded template={template} mountPrefix={`mmd-${dialogId}`} label="Diagram" />
        </figure>
      </DialogContent>
    </Dialog>
  );
}

export { MermaidBody, MermaidExpandDialog, MermaidFallback, MermaidToolbar };
export type { MermaidRenderState };
