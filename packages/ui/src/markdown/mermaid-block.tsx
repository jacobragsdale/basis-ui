/* Lazy, safe Mermaid diagram block component with viewport gating, theme-change refresh, and source fallback. */

import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement, RefObject } from "react";

import { themeChangeEvent } from "#theme/preferences.ts";

import {
  MermaidBody,
  MermaidExpandDialog,
  MermaidFallback,
  MermaidToolbar,
} from "./mermaid-parts.tsx";
import type { MermaidRenderState } from "./mermaid-parts.tsx";
import { renderMermaidTemplate, supportsSvgLayout, themeKeyOf } from "./mermaid-render.ts";
import type { MermaidLoader } from "./mermaid-render.ts";
import { isSupportedDiagram, stripMermaidDirectives } from "./mermaid-sanitize.ts";

/** Source larger than 16 kB requires an explicit click to draw so giant graphs never stall a shared vCPU. */
const autoRenderLimit = 16_000;
const scrollMargin = "200px";

const noop = (): void => {
  // No cleanup required.
};

interface MermaidBlockProps {
  readonly code: string;
  readonly diagrams?: MermaidLoader | undefined;
}

/** Observes when a diagram block enters the viewport and tracks theme changes. */
function useDiagramTriggers(
  containerRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
): { readonly visible: boolean; readonly themeTick: number } {
  const [visible, setVisible] = useState(
    () => !enabled || typeof IntersectionObserver === "undefined",
  );
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => {
    const node = containerRef.current;
    if (!enabled || visible || typeof IntersectionObserver === "undefined" || node === null) {
      return noop;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: scrollMargin, scrollMargin },
    );
    observer.observe(node);
    return (): void => {
      observer.disconnect();
    };
  }, [containerRef, enabled, visible]);

  useEffect(() => {
    if (!enabled) {
      return noop;
    }
    const onThemeChange = (): void => {
      setThemeTick((tick) => tick + 1);
    };
    globalThis.addEventListener(themeChangeEvent, onThemeChange);
    return (): void => {
      globalThis.removeEventListener(themeChangeEvent, onThemeChange);
    };
  }, [enabled]);

  return { themeTick, visible };
}

/** Starts one abortable Mermaid render call, reporting either ready or fallback state. */
function startMermaidRender(options: {
  readonly cleaned: string;
  readonly element: HTMLDivElement | null;
  readonly loader: MermaidLoader;
  readonly onState: (next: MermaidRenderState) => void;
}): () => void {
  const controller = new AbortController();
  const { mode, theme } = themeKeyOf(options.element);
  const run = async (): Promise<void> => {
    try {
      const template = await renderMermaidTemplate({
        cleaned: options.cleaned,
        loader: options.loader,
        mode,
        theme,
      });
      if (!controller.signal.aborted) {
        options.onState({ kind: "ready", template });
      }
    } catch {
      if (!controller.signal.aborted) {
        options.onState({ kind: "fallback", reason: "Could not render Mermaid diagram." });
      }
    }
  };
  run().catch(noop);
  return (): void => {
    controller.abort();
  };
}

/** Runs the async Mermaid render effect when visible and approved. */
function useMermaidRender(options: {
  readonly active: boolean;
  readonly cleaned: string;
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly diagrams: MermaidLoader | undefined;
  readonly themeTick: number;
}): MermaidRenderState {
  const [state, setState] = useState<MermaidRenderState>({ kind: "idle" });
  const { active, cleaned, containerRef, diagrams, themeTick } = options;

  useEffect(
    () =>
      active && diagrams !== undefined && themeTick >= 0
        ? startMermaidRender({
            cleaned,
            element: containerRef.current,
            loader: diagrams,
            onState: setState,
          })
        : noop,
    [active, cleaned, containerRef, diagrams, themeTick],
  );

  return state;
}

/** Computes the optional note explaining why a Mermaid block fell back to source. */
function fallbackNote(
  state: MermaidRenderState,
  hasLoader: boolean,
  supported: boolean,
): string | undefined {
  if (state.kind === "fallback") {
    return state.reason;
  }
  if (hasLoader && !supported) {
    return "Unsupported Mermaid diagram type; showing source.";
  }
  return undefined;
}

interface MermaidCardProps {
  readonly code: string;
  readonly cleaned: string;
  readonly diagrams: MermaidLoader;
}

interface MermaidCardState {
  readonly approved: boolean;
  readonly expanded: boolean;
  readonly handleApprove: () => void;
  readonly handleExpand: () => void;
  readonly handleOpenChange: (next: boolean) => void;
  readonly handleView: (next: "diagram" | "source") => void;
  readonly state: MermaidRenderState;
  readonly view: "diagram" | "source";
}

/** State bundle for an interactive Mermaid card (keeps refs separate for React Compiler). */
function useMermaidCardState(
  containerRef: RefObject<HTMLDivElement | null>,
  cleaned: string,
  diagrams: MermaidLoader,
): MermaidCardState {
  const [view, setView] = useState<"diagram" | "source">("diagram");
  const [expanded, setExpanded] = useState(false);
  const [approved, setApproved] = useState(() => cleaned.length <= autoRenderLimit);
  const { themeTick, visible } = useDiagramTriggers(containerRef, true);
  const state = useMermaidRender({
    active: visible && approved,
    cleaned,
    containerRef,
    diagrams,
    themeTick,
  });
  return {
    approved,
    expanded,
    handleApprove: (): void => {
      setApproved(true);
    },
    handleExpand: (): void => {
      setExpanded(true);
    },
    handleOpenChange: setExpanded,
    handleView: setView,
    state,
    view,
  };
}

/** Interactive rendered Mermaid container (toolbar, body, and expand dialog). */
function MermaidCard({ code, cleaned, diagrams }: MermaidCardProps): ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const card = useMermaidCardState(containerRef, cleaned, diagrams);
  const idBase = useId().replaceAll(":", "");

  if (card.state.kind === "fallback") {
    return <MermaidFallback code={code} note={card.state.reason} />;
  }
  return (
    <div
      ref={containerRef}
      data-slot="mermaid-block"
      className="rounded-md border border-edge bg-card"
    >
      <MermaidToolbar
        view={card.view}
        onView={card.handleView}
        canExpand={card.state.kind === "ready" && card.view === "diagram"}
        onExpand={card.handleExpand}
        code={code}
      />
      <MermaidBody
        view={card.view}
        code={code}
        cleanedLength={cleaned.length}
        approved={card.approved}
        onApprove={card.handleApprove}
        state={card.state}
        inlineId={`${idBase}-in`}
      />
      {card.state.kind === "ready" && (
        <MermaidExpandDialog
          open={card.expanded}
          onOpenChange={card.handleOpenChange}
          template={card.state.template}
          dialogId={`${idBase}-dlg`}
        />
      )}
    </div>
  );
}

/** Renders a fenced `mermaid` block with Diagram/Source toggle, Expand Dialog, CopyButton, and source fallback. */
function MermaidBlock({ code, diagrams }: MermaidBlockProps): ReactElement {
  const cleaned = stripMermaidDirectives(code);
  const supported = isSupportedDiagram(cleaned);
  if (diagrams === undefined || !supportsSvgLayout() || !supported) {
    return (
      <MermaidFallback
        code={code}
        note={fallbackNote({ kind: "idle" }, diagrams !== undefined, supported)}
      />
    );
  }
  return <MermaidCard code={code} cleaned={cleaned} diagrams={diagrams} />;
}

export { MermaidBlock };
export type { MermaidLoader } from "./mermaid-render.ts";
export type { MermaidBlockProps };
