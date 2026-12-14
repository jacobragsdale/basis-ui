/* Ink light/dark Monaco theme synchronization backed by live CSS custom properties and `.dark` class observation. */

import { editor } from "./monaco.ts";

const INK_LIGHT_THEME = "basis-ink-light";
const INK_DARK_THEME = "basis-ink-dark";

type InkThemeName = typeof INK_LIGHT_THEME | typeof INK_DARK_THEME;

interface InkPalette {
  readonly background: string;
  readonly foreground: string;
  readonly muted: string;
  readonly mutedForeground: string;
  readonly border: string;
  readonly popover: string;
  readonly popoverForeground: string;
  readonly primary: string;
  readonly selection: string;
  readonly highlight: string;
  readonly syntaxComment: string;
  readonly syntaxKeyword: string;
  readonly syntaxString: string;
  readonly syntaxNumber: string;
  readonly syntaxType: string;
  readonly syntaxAdded: string;
  readonly syntaxRemoved: string;
  readonly addedBg: string;
  readonly removedBg: string;
}

const lightFallback: InkPalette = {
  addedBg: "#e6f5eb",
  background: "#ffffff",
  border: "#ced6e0",
  foreground: "#171f2b",
  highlight: "#f7ebc8",
  muted: "#e6ebf1",
  mutedForeground: "#4c5b70",
  popover: "#ffffff",
  popoverForeground: "#171f2b",
  primary: "#0d6396",
  removedBg: "#fbeae8",
  selection: "#dbeaf5",
  syntaxAdded: "#1b7843",
  syntaxComment: "#4c5b70",
  syntaxKeyword: "#0d6396",
  syntaxNumber: "#0c62a8",
  syntaxRemoved: "#b5261e",
  syntaxString: "#1b7843",
  syntaxType: "#8c5705",
};

const darkFallback: InkPalette = {
  addedBg: "#1b3326",
  background: "#161d29",
  border: "#323f54",
  foreground: "#edf2f8",
  highlight: "#3b3019",
  muted: "#222c3c",
  mutedForeground: "#a8b8ce",
  popover: "#1b2433",
  popoverForeground: "#edf2f8",
  primary: "#74bee8",
  removedBg: "#3b1f22",
  selection: "#213954",
  syntaxAdded: "#58d48c",
  syntaxComment: "#a8b8ce",
  syntaxKeyword: "#74bee8",
  syntaxNumber: "#76b9f0",
  syntaxRemoved: "#f28c82",
  syntaxString: "#58d48c",
  syntaxType: "#e5b54c",
};

let probeContext: CanvasRenderingContext2D | null | undefined;

function toHexByte(channel: number): string {
  return channel.toString(16).padStart(2, "0");
}

function getProbeContext(): CanvasRenderingContext2D | null {
  if (probeContext !== undefined) {
    return probeContext;
  }
  if (typeof document === "undefined") {
    probeContext = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    probeContext = canvas.getContext("2d", { willReadFrequently: true });
  } catch {
    probeContext = null;
  }
  return probeContext;
}

/** Converts any CSS color value (including Ink's `oklch(...)` tokens) into a `#rrggbb` hex string for Monaco. */
function cssColorToHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    return fallback;
  }
  if (/^#[\da-f]{6}(?:[\da-f]{2})?$/iu.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const ctx = getProbeContext();
  if (ctx === null) {
    return fallback;
  }
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = fallback;
  ctx.fillStyle = trimmed;
  ctx.fillRect(0, 0, 1, 1);
  const pixel = ctx.getImageData(0, 0, 1, 1).data;
  const r = pixel[0] ?? 0;
  const g = pixel[1] ?? 0;
  const b = pixel[2] ?? 0;
  const a = pixel[3] ?? 255;
  if (a === 0) {
    return fallback;
  }
  const base = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
  return a < 255 ? `${base}${toHexByte(a)}` : base;
}

function readPalette(dark: boolean): InkPalette {
  const fb = dark ? darkFallback : lightFallback;
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return fb;
  }
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string): string =>
    cssColorToHex(styles.getPropertyValue(name), fallback);
  return {
    addedBg: token("--success-subtle", fb.addedBg),
    background: token("--card", fb.background),
    border: token("--border", fb.border),
    foreground: token("--foreground", fb.foreground),
    highlight: token("--highlight", fb.highlight),
    muted: token("--muted", fb.muted),
    mutedForeground: token("--muted-foreground", fb.mutedForeground),
    popover: token("--popover", fb.popover),
    popoverForeground: token("--popover-foreground", fb.popoverForeground),
    primary: token("--primary", fb.primary),
    removedBg: token("--destructive-subtle", fb.removedBg),
    selection: token("--selection", fb.selection),
    syntaxAdded: token("--syntax-added", fb.syntaxAdded),
    syntaxComment: token("--syntax-comment", fb.syntaxComment),
    syntaxKeyword: token("--syntax-keyword", fb.syntaxKeyword),
    syntaxNumber: token("--syntax-number", fb.syntaxNumber),
    syntaxRemoved: token("--syntax-removed", fb.syntaxRemoved),
    syntaxString: token("--syntax-string", fb.syntaxString),
    syntaxType: token("--syntax-type", fb.syntaxType),
  };
}

function stripHash(hex: string): string {
  return hex.startsWith("#") ? hex.slice(1) : hex;
}

function buildThemeData(dark: boolean, p: InkPalette): editor.IStandaloneThemeData {
  return {
    base: dark ? "vs-dark" : "vs",
    colors: {
      "diffEditor.insertedLineBackground": `${p.addedBg}b0`,
      "diffEditor.insertedTextBackground": `${p.addedBg}e0`,
      "diffEditor.removedLineBackground": `${p.removedBg}b0`,
      "diffEditor.removedTextBackground": `${p.removedBg}e0`,
      "editor.background": p.background,
      "editor.findMatchBackground": p.highlight,
      "editor.findMatchHighlightBackground": `${p.highlight}99`,
      "editor.foreground": p.foreground,
      "editor.inactiveSelectionBackground": `${p.selection}aa`,
      "editor.lineHighlightBackground": `${p.muted}66`,
      "editor.selectionBackground": p.selection,
      "editorCursor.foreground": p.primary,
      "editorGutter.background": p.background,
      "editorHoverWidget.background": p.popover,
      "editorHoverWidget.border": p.border,
      "editorHoverWidget.foreground": p.popoverForeground,
      "editorIndentGuide.activeBackground1": p.border,
      "editorIndentGuide.background1": `${p.border}66`,
      "editorLineNumber.activeForeground": p.foreground,
      "editorLineNumber.foreground": p.mutedForeground,
      "editorSuggestWidget.background": p.popover,
      "editorSuggestWidget.border": p.border,
      "editorSuggestWidget.foreground": p.popoverForeground,
      "editorSuggestWidget.selectedBackground": p.selection,
      "editorWidget.background": p.popover,
      "editorWidget.border": p.border,
      "editorWidget.foreground": p.popoverForeground,
      focusBorder: p.primary,
    },
    inherit: true,
    rules: [
      { fontStyle: "italic", foreground: stripHash(p.syntaxComment), token: "comment" },
      { foreground: stripHash(p.syntaxKeyword), token: "keyword" },
      { foreground: stripHash(p.syntaxKeyword), token: "keyword.md" },
      { foreground: stripHash(p.syntaxString), token: "string" },
      { foreground: stripHash(p.syntaxString), token: "string.value.json" },
      { foreground: stripHash(p.syntaxKeyword), token: "string.key.json" },
      { foreground: stripHash(p.syntaxNumber), token: "number" },
      { foreground: stripHash(p.syntaxType), token: "type" },
      { foreground: stripHash(p.syntaxType), token: "tag" },
      { foreground: stripHash(p.syntaxAdded), token: "inserted" },
      { foreground: stripHash(p.syntaxRemoved), token: "deleted" },
      { fontStyle: "bold", foreground: stripHash(p.syntaxKeyword), token: "strong" },
      { fontStyle: "italic", foreground: stripHash(p.syntaxType), token: "emphasis" },
    ],
  };
}

/** Returns the Ink Monaco theme name matching the current `.dark` class on `document.documentElement`. */
function getActiveInkThemeName(): InkThemeName {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return INK_DARK_THEME;
  }
  return INK_LIGHT_THEME;
}

/** Defines Ink's light/dark Monaco themes from resolved CSS tokens and activates the current mode. */
function syncInkTheme(): InkThemeName {
  const isDark =
    typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const active = isDark ? INK_DARK_THEME : INK_LIGHT_THEME;
  editor.defineTheme(
    INK_LIGHT_THEME,
    buildThemeData(false, isDark ? lightFallback : readPalette(false)),
  );
  editor.defineTheme(
    INK_DARK_THEME,
    buildThemeData(true, isDark ? readPalette(true) : darkFallback),
  );
  editor.setTheme(active);
  return active;
}

const themeListeners = new Set<(theme: InkThemeName) => void>();
let classObserver: MutationObserver | undefined;
let lastObservedDark: boolean | undefined;

/** Subscribes to `document.documentElement` `.dark` class changes and keeps Monaco's theme synchronized. */
function subscribeInkTheme(listener?: (theme: InkThemeName) => void): () => void {
  const current = syncInkTheme();
  listener?.(current);
  if (listener !== undefined) {
    themeListeners.add(listener);
  }
  if (
    classObserver === undefined &&
    typeof document !== "undefined" &&
    typeof MutationObserver !== "undefined"
  ) {
    lastObservedDark = document.documentElement.classList.contains("dark");
    classObserver = new MutationObserver(() => {
      const nowDark = document.documentElement.classList.contains("dark");
      if (nowDark === lastObservedDark) {
        return;
      }
      lastObservedDark = nowDark;
      const next = syncInkTheme();
      for (const fn of themeListeners) {
        fn(next);
      }
    });
    classObserver.observe(document.documentElement, {
      attributeFilter: ["class"],
      attributes: true,
    });
  }
  return () => {
    if (listener !== undefined) {
      themeListeners.delete(listener);
    }
    if (themeListeners.size === 0 && classObserver !== undefined) {
      classObserver.disconnect();
      classObserver = undefined;
      lastObservedDark = undefined;
    }
  };
}

export {
  cssColorToHex,
  getActiveInkThemeName,
  INK_DARK_THEME,
  INK_LIGHT_THEME,
  subscribeInkTheme,
  syncInkTheme,
};
export type { InkThemeName };
