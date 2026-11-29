/* What a phone's tab bar and back bar decide, apart from drawing: which tab a page lights, and where back goes when
 * the user has nowhere to go back to, such as a link opened from a message. */

import type { ComponentType, SVGProps } from "react";

import type { RouteEntry } from "./route-entries.ts";

/** One of a phone's tabs: a place a visit starts from. */
interface PhoneTab {
  /** The page it opens, such as `/` or `/favourites`. */
  readonly to: string;
  /** Its one-word name, under its icon. */
  readonly label: string;
  /** Its icon, one of `@basis/ui`'s. */
  readonly icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** The other paths it stays lit on, with every page under each, such as `["/artists", "/movements"]` for a Browse
   * tab; the pages under `to` itself light it unless `to` is `/`. */
  readonly holds?: readonly string[];
}

/** Where back goes, named, and whether it goes back through the history or up to that page. */
interface BackTarget {
  readonly to: string;
  readonly label: string;
  readonly through: "history" | "up";
}

function under(path: string, root: string): boolean {
  return path === root || (root !== "/" && path.startsWith(`${root}/`));
}

/** Whether a tab is lit on a path: its own page, a page under it, or under one it holds. */
function holdsPath(tab: PhoneTab, path: string): boolean {
  return under(path, tab.to) || (tab.holds ?? []).some((root) => under(path, root));
}

/** Whether a path is a tab's own page, which has no back bar. */
function isTabPage(tabs: readonly PhoneTab[], path: string): boolean {
  return tabs.some((tab) => tab.to === path);
}

/** The page one step up from a path, named: its parent when the app has a page there with a title, else the tab the
 * path sits under, else the first tab. */
function upTargetOf(
  path: string,
  tabs: readonly PhoneTab[],
  entries: readonly RouteEntry[],
): BackTarget | undefined {
  const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
  const entry = parent === "" ? undefined : entries.find((each) => each.to === parent);
  if (entry !== undefined) {
    return { label: entry.title, through: "up", to: entry.to };
  }
  const tab = tabs.find((each) => holdsPath(each, path)) ?? tabs[0];
  return tab === undefined ? undefined : { label: tab.label, through: "up", to: tab.to };
}

export { holdsPath, isTabPage, upTargetOf };
export type { BackTarget, PhoneTab };
