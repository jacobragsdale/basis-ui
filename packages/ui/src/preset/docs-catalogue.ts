/* The installed catalogue as `vp run docs` reads it: an entry by its name, for `vp run docs NAME`, and every entry and
 * icon as `vp run docs --search WORDS` reads them. */

import type { Catalogue, CatalogueProp } from "#catalogue/format.ts";

import type { Entry } from "./docs-entry.ts";
import { searchable, wordsOf } from "./docs-search.ts";
import type { Searchable } from "./docs-search.ts";

/** A component's or a type's own props or fields, not those it takes from a library. */
function own(props: readonly CatalogueProp[] = []): CatalogueProp[] {
  return props.filter((prop) => prop.from === undefined);
}

/** The catalogue's entries, as the search sees them, each with its own props or fields. */
function catalogueSearchables(catalogue: Catalogue): Searchable[] {
  return [
    ...catalogue.components.map(({ family, module, name, props, purpose, use }) =>
      searchable({ kind: "component", module, name, props: own(props) }, [purpose, use, family]),
    ),
    ...catalogue.functions.map(({ module, name, properties, purpose, use }) =>
      searchable({ kind: "function", module, name, props: own(properties) }, [
        purpose,
        use,
        module,
      ]),
    ),
    ...catalogue.types.map(({ fields, module, name, purpose }) =>
      searchable({ kind: "type", module, name, props: own(fields) }, [purpose, module]),
    ),
    ...catalogue.modules.map(({ name, purpose }) =>
      searchable({ kind: "module", module: name, name }, [purpose]),
    ),
  ];
}

/** Every icon, found by its names and its group's. */
function iconSearchables(catalogue: Catalogue): Searchable[] {
  return catalogue.iconGroups.flatMap(({ icons, name: group }) =>
    icons.map((icon) => ({
      ...searchable({ kind: "icon", module: "@basis/ui", name: icon.name }, [
        `lucide's ${icon.lucide}, in ${group}`,
        group,
      ]),
      nameWords: wordsOf([icon.name, ...icon.aliases].join(" ")),
    })),
  );
}

/** The first entry whose name `same` accepts: a component, a function, a type, then a module. */
function entryMatching(
  catalogue: Catalogue,
  same: (candidate: string) => boolean,
): Entry | undefined {
  const component = catalogue.components.find((entry) => same(entry.name));
  const fn = catalogue.functions.find((entry) => same(entry.name));
  const type = catalogue.types.find((entry) => same(entry.name));
  const module = catalogue.modules.find(
    (entry) => same(entry.name) || same(entry.name.replace(/^@basis\/ui\//u, "")),
  );
  return (
    (component && { entry: component, kind: "component" }) ??
    (fn && { entry: fn, kind: "function" }) ??
    (type && { entry: type, kind: "type" }) ??
    (module && { entry: module, kind: "module" })
  );
}

/** The entry named `name`: exactly, then ignoring case. A module is named in full, or `@basis/ui`'s by its subpath alone,
 * as `dates`. */
function entryNamed(catalogue: Catalogue, name: string): Entry | undefined {
  const exact = (candidate: string): boolean => candidate === name;
  const loose = (candidate: string): boolean => candidate.toLowerCase() === name.toLowerCase();
  for (const same of [exact, loose]) {
    const found = entryMatching(catalogue, same);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

export { catalogueSearchables, entryNamed, iconSearchables };
