/* The icons in `vp run docs`, from the installed catalogue's `iconGroups`:
 *
 *   vp run docs icons      every icon, by group, an older alias in brackets after the name it stands for
 *   vp run docs NAME       one icon, by its name or an alias: that it exists, how to import it, and its group */

import type { Catalogue, CatalogueIcon } from "#catalogue/format.ts";

import { wrap } from "./docs-entry.ts";

/** An icon, the group it is in, and the name it was asked for by, which may be an alias. */
interface FoundIcon {
  readonly icon: CatalogueIcon;
  readonly group: string;
  readonly asked: string;
}

/** The name an icon goes by in a list: its own, then its aliases in brackets. */
function iconLabel(icon: CatalogueIcon): string {
  return icon.aliases.length === 0 ? icon.name : `${icon.name} (${icon.aliases.join(", ")})`;
}

/** Every icon, as the list prints them. */
function allIcons(catalogue: Catalogue): FoundIcon[] {
  return catalogue.iconGroups.flatMap(({ icons, name }) =>
    icons.map((icon) => ({ asked: icon.name, group: name, icon })),
  );
}

/** The icon named `name`, by its own name or an alias, exactly or ignoring case. */
function iconNamed(catalogue: Catalogue, name: string): FoundIcon | undefined {
  const all = allIcons(catalogue);
  for (const same of [
    (one: string): boolean => one === name,
    (one: string): boolean => one.toLowerCase() === name.toLowerCase(),
  ]) {
    for (const found of all) {
      const asked = [found.icon.name, ...found.icon.aliases].find((one) => same(one));
      if (asked !== undefined) {
        return { ...found, asked };
      }
    }
  }
  return undefined;
}

const usage =
  "Import one by name, as import { ArrowUpDownIcon } from \"@basis/ui\";, and print one with vp run docs NAME. An icon takes an <svg> element's props, IconProps: the component it sits in sizes it, its colour is the text's, and one that stands alone takes an aria-label. A route's sidebar icon is staticData: { icon: TableIcon }.";

/** `vp run docs icons`. */
function iconsText(catalogue: Catalogue): string {
  const count = allIcons(catalogue).length;
  return [
    ...wrap(
      `@basis/ui's ${String(count)} icons, lucide's drawings under lucide-react's names, by group; an older name in brackets is the same icon.`,
    ),
    ...catalogue.iconGroups.flatMap(({ icons, name }) => [
      "",
      `${name}:`,
      ...wrap(`${icons.map((icon) => iconLabel(icon)).join(", ")}.`, "  "),
    ]),
    "",
    ...wrap(usage),
  ].join("\n");
}

/** What an icon's aliases are, when it has any. */
function aliasesLine({ aliases }: CatalogueIcon): string {
  if (aliases.length === 0) {
    return "";
  }
  const plural = aliases.length === 1 ? "" : "s";
  return ` It is also exported as ${aliases.join(" and ")}, lucide's older name${plural}.`;
}

/** `vp run docs NAME` for an icon. */
function iconText(catalogue: Catalogue, { asked, group, icon }: FoundIcon): string {
  const others = catalogue.iconGroups
    .find(({ name }) => name === group)
    ?.icons.filter((other) => other.name !== icon.name)
    .map((other) => other.name);
  const alias =
    asked === icon.name
      ? aliasesLine(icon)
      : ` ${asked} is lucide's older name for ${icon.name}, the same icon, and either imports it.`;
  return [
    `${asked}, an icon from @basis/ui: import { ${asked} } from "@basis/ui";`,
    ...wrap(`lucide's ${icon.lucide}, in ${group}.${alias}`),
    ...wrap(
      `It takes an <svg> element's props, IconProps: the component it sits in sizes it, as a Button or the sidebar does, its colour is the text's, and one that stands alone takes an aria-label. In a route: staticData: { icon: ${asked}, title: "…" }.`,
    ),
    "",
    ...wrap(`Also in ${group}: ${(others ?? []).join(", ")}. vp run docs icons lists every icon.`),
  ].join("\n");
}

/** `vp run docs icons --json`. */
function iconsJson(catalogue: Catalogue): string {
  return JSON.stringify(
    { groups: catalogue.iconGroups, kind: "icons", module: "@basis/ui" },
    undefined,
    2,
  );
}

/** `vp run docs NAME --json` for an icon. */
function iconJson({ asked, group, icon }: FoundIcon): string {
  return JSON.stringify({ asked, group, kind: "icon", module: "@basis/ui", ...icon }, undefined, 2);
}

export { allIcons, iconJson, iconLabel, iconNamed, iconsJson, iconsText, iconText };
export type { FoundIcon };
