/* The icons in the catalogue: each drawing `@basis/ui` copies from lucide, under its current name and its older
 * aliases, in a group an agent scans for one, so `vp run docs icons` lists them and `vp run docs NAME` finds one by any
 * of its names. A drawing added to src/vendor/lucide joins a group here; the catalogue's build fails until it does. */

import type { CatalogueIconGroup } from "./format.ts";

/** Each group's drawings, by their file's name in src/vendor/lucide, which is lucide's own name for the drawing. */
const groups: Readonly<Record<string, readonly string[]>> = {
  "Arrows and chevrons": [
    "arrow-down",
    "arrow-down-wide-narrow",
    "arrow-left",
    "arrow-right",
    "arrow-up",
    "arrow-up-down",
    "arrow-up-narrow-wide",
    "arrow-up-right",
    "chevron-down",
    "chevron-left",
    "chevron-right",
    "chevron-up",
    "chevrons-down-up",
    "chevrons-left",
    "chevrons-right",
    "chevrons-up-down",
    "refresh-cw",
    "trending-down",
    "trending-up",
    "undo-2",
  ],
  "Charts and data": [
    "chart-candlestick",
    "chart-column",
    "chart-line",
    "chart-pie",
    "chart-scatter",
    "funnel",
    "gauge",
    "group",
    "sigma",
    "table",
  ],
  "Status and alerts": [
    "check",
    "circle",
    "circle-check",
    "circle-check-big",
    "circle-exclamation-point",
    "circle-x",
    "info",
    "loader-circle",
    "octagon-x",
    "triangle-exclamation-point",
  ],
  Actions: [
    "copy",
    "download",
    "expand",
    "external-link",
    "eye",
    "eye-off",
    "log-out",
    "maximize-2",
    "minimize-2",
    "minus",
    "pencil",
    "pin",
    "plus",
    "search",
    "shuffle",
    "square-pen",
    "trash",
    "upload",
    "x",
  ],
  "Layout and menus": [
    "columns-3",
    "ellipsis",
    "ellipsis-vertical",
    "grip-vertical",
    "layout-dashboard",
    "menu",
    "panel-left",
    "settings",
  ],
  "Things and people": [
    "calendar",
    "clock",
    "compass",
    "dices",
    "heart",
    "heart-filled",
    "image",
    "images",
    "inbox",
    "landmark",
    "palette",
    "sparkles",
    "sun",
    "sun-moon",
    "thumbs-down",
    "user",
    "users",
  ],
};

/** The name lucide-react gives a drawing now, as `ArrowUpDownIcon` for `arrow-up-down`. */
function currentName(drawing: string): string {
  const words = drawing.split("-").map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`);
  return `${words.join("")}Icon`;
}

/** The icons by group, from each exported icon name and the file of the drawing it names. */
function iconGroups(exported: readonly { name: string; file: string }[]): CatalogueIconGroup[] {
  const byDrawing = Map.groupBy(exported, ({ file }) =>
    file.replace(/^src\/vendor\/lucide\//u, "").replace(/\.tsx$/u, ""),
  );
  const grouped = new Set(Object.values(groups).flat());
  const loose = [...byDrawing.keys()].filter((drawing) => !grouped.has(drawing));
  if (loose.length > 0) {
    throw new Error(
      `ERROR src/vendor/lucide/${loose.join(".tsx, ")}.tsx is in no group of icons: add it to one in src/catalogue/icons.ts.`,
    );
  }
  return Object.entries(groups).map(([name, drawings]) => ({
    icons: drawings.flatMap((drawing) => {
      const names = (byDrawing.get(drawing) ?? []).map((icon) => icon.name);
      const [first] = names;
      const current = names.includes(currentName(drawing)) ? currentName(drawing) : first;
      return current === undefined
        ? []
        : [
            {
              aliases: names.filter((alias) => alias !== current).toSorted(),
              lucide: drawing,
              name: current,
            },
          ];
    }),
    name,
  }));
}

export { iconGroups };
