/* The component catalogue (src/catalogue/build.ts) is what agents that never read this package's code learn it from, so
 * it must be current, every entry must say what it is for, each family's example must compile in an app, each prop it
 * lists must be one the component takes, and every type an entry names must be defined beside it. */

import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import { controlsOf } from "#catalogue/ast.ts";
import { buildCatalogue, catalogueText } from "#catalogue/build.ts";
import type { Catalogue, CatalogueComponent } from "#catalogue/build.ts";
import { exampleErrors } from "#catalogue/examples.ts";

const catalogue = buildCatalogue();

function component(name: string): CatalogueComponent | undefined {
  return catalogue.components.find((entry) => entry.name === name);
}

/** A type's fields, each as `name?: type`. */
function fieldsOf(name: string): string[] {
  return (
    catalogue.types
      .find((type) => type.name === name)
      ?.fields?.map((field) => `${field.name}${field.optional ? "?" : ""}: ${field.type}`) ?? []
  );
}

/** Families whose example waits, with the reason: none may wait without one. */
const examplesWaiting: Readonly<Record<string, string>> = {
  "@basis/ui/analytics grid":
    "grid.tsx is at max-lines' 300; useDataset's example shows the Grid until it has room for its own",
};

describe("the component catalogue", () => {
  test("catalogue.json is what the source holds now", () => {
    const written = readFileSync(new URL("../catalogue.json", import.meta.url), "utf8");
    expect(written, "catalogue.json is stale: run vp run @basis/ui#catalogue").toBe(
      catalogueText(),
    );
  });

  test("every component, hook, function and module says what it is for", () => {
    const silent = [...catalogue.components, ...catalogue.functions, ...catalogue.modules].filter(
      (entry) => entry.purpose === "",
    );
    expect(
      silent.map((entry) => entry.name),
      "give each a doc comment saying what it is for",
    ).toStrictEqual([]);
  });

  test("every prop the packages declare themselves says what it does", () => {
    const undescribed = catalogue.components.flatMap((entry) =>
      entry.props
        .filter((prop) => prop.from === undefined && prop.description === "")
        .map((prop) => `${entry.name}.${prop.name}`),
    );
    expect(undescribed, "give each prop a doc comment saying what it does").toStrictEqual([]);
  });

  test("every family has an example", () => {
    const families = Map.groupBy(
      catalogue.components,
      (entry) => `${entry.module} ${entry.family}`,
    );
    const without = [...families].flatMap(([family, members]) =>
      members.some((member) => member.example !== undefined) || family in examplesWaiting
        ? []
        : [family],
    );
    expect(without, "add an @example to the family's main component").toStrictEqual([]);
  });
});

describe("what the component catalogue lists", () => {
  test("lists the components an app builds with, with their props and variants", () => {
    const button = component("Button");
    expect(button?.variants["variant"]?.options).toContain("outline");
    expect(button?.extends).toStrictEqual(['ComponentProps<"button">']);
    expect(component("DataTable")?.props.find((prop) => prop.name === "rowCap")?.optional).toBe(
      true,
    );
    expect(catalogue.icons.length).toBeGreaterThan(0);
  });

  test("lists every icon by group, under its current name with its older aliases, and no type among them", () => {
    const grouped = catalogue.iconGroups.flatMap(({ icons }) =>
      icons.flatMap((icon) => [icon.name, ...icon.aliases]),
    );
    expect(grouped.toSorted()).toStrictEqual(catalogue.icons);
    expect(catalogue.icons).not.toContain("IconProps");
    const sorting = catalogue.iconGroups
      .find(({ name }) => name === "Arrows and chevrons")
      ?.icons.find(({ lucide }) => lucide === "arrow-down-wide-narrow");
    expect(sorting).toStrictEqual({
      aliases: ["SortDescIcon"],
      lucide: "arrow-down-wide-narrow",
      name: "ArrowDownWideNarrowIcon",
    });
  });

  test("lists the props a component takes from Base UI, with their docs and defaults", () => {
    const select = component("Select");
    const names = select?.props.map((prop) => prop.name);
    expect(names).toStrictEqual(expect.arrayContaining(["items", "value", "onValueChange"]));
    const modal = select?.props.find((prop) => prop.name === "modal");
    expect(modal).toMatchObject({ default: "true", from: "@base-ui/react" });
    expect(modal?.description).not.toBe("");
  });

  test("a component's own prop wins over the one it narrows from Base UI", () => {
    const className = component("SelectTrigger")?.props.find((prop) => prop.name === "className");
    expect(className?.from).toBeUndefined();
    expect(className?.type).toBe("string");
  });

  test("lists the hooks and functions beside the components, and the subpath modules", () => {
    const names = catalogue.functions.map((entry) => `${entry.module} ${entry.kind} ${entry.name}`);
    expect(names).toStrictEqual(
      expect.arrayContaining([
        "@basis/ui constant toast",
        "@basis/ui hook useSession",
        "@basis/ui function numberText",
        "@basis/ui/dates function settlementDate",
        "@basis/ui/analytics hook useDataset",
      ]),
    );
    expect(catalogue.modules.map((module) => module.name)).toStrictEqual(
      expect.arrayContaining(["@basis/ui/numbers", "@basis/ui/testing", "@basis/ui/analytics"]),
    );
  });

  test("defines the types its entries name", () => {
    const defined = new Set(catalogue.types.map((type) => type.name));
    for (const name of [
      "DataTableColumn",
      "DisplayFormat",
      "DateRange",
      "NumericValue",
      "SignIn",
    ]) {
      expect(defined, name).toContain(name);
    }
    const column = catalogue.types.find((type) => type.name === "DataTableColumn");
    expect(column?.fields?.map((field) => field.name)).toStrictEqual(
      expect.arrayContaining(["id", "header", "value", "cell", "variant"]),
    );
  });

  test("lists parallax's components and every LayoutInput field, each described", () => {
    expect(component("Grid")?.module).toBe("@basis/ui/analytics");
    const layout = catalogue.types.find((type) => type.name === "LayoutInput");
    const fields = layout?.fields ?? [];
    expect(fields.map((field) => field.name)).toStrictEqual(
      expect.arrayContaining([
        "group_by",
        "measures",
        "filters",
        "sort",
        "formats",
        "pinned",
        "cells",
        "rules",
      ]),
    );
    expect(fields.filter((field) => field.description === "")).toStrictEqual([]);
    expect(fields.find((field) => field.name === "cells")?.type).toContain('{ kind: "heat"');
    expect(fields.find((field) => field.name === "group_by")).toMatchObject({
      default: "[]",
      optional: true,
      type: "string[]",
    });
  });
});

/** A type's definition, as the catalogue writes it. */
function definition(name: string): string | undefined {
  return catalogue.types.find((type) => type.name === name)?.definition;
}

test("defines a type inferred from a union schema by its members, each kind of display format and of cell", () => {
  expect(definition("DisplayFormat")).toContain(
    '{ kind: "price32"; step?: "32nd" | "half" | "quarter" | "eighth" }',
  );
  expect(definition("LayoutCell")).toContain('{ kind: "bar"; from: "zero" | "min" }');
});

describe("what the catalogue lists of classes, a Zod object's fields and a component's controls", () => {
  test("lists a class's public properties, its constructor and the types they name", () => {
    const apiError = catalogue.functions.find((entry) => entry.name === "ApiError");
    expect(
      apiError?.properties?.map((property) => `${property.name}: ${property.type}`),
    ).toStrictEqual(["status: number", "problem: TProblem"]);
    expect(apiError?.construct?.signature).toBe(
      "new ApiError(status: number, problem: TProblem, message: string)",
    );
    const formatError = catalogue.functions.find((entry) => entry.name === "FormatError");
    expect(formatError?.construct, "an @internal constructor is left out").toBeUndefined();
  });

  test("reads the fields of a loose object schema and of one schema extending another", () => {
    expect(fieldsOf("Problem")).toStrictEqual([
      "detail?: string | null",
      "instance?: string | null",
      "status?: number",
      "title?: string",
      "type: string",
    ]);
    expect(fieldsOf("ValidationProblem").at(-1)).toBe("errors: FieldError[]");
  });

  test("reads a doc comment's @controls, and refuses a line that names no control", () => {
    expect(
      controlsOf(
        '@controls\n- checkbox "Select {rowLabel}": each row\'s,\n  named by `rowLabel`.\n- status holding "3 rows"\n@example',
      ),
    ).toStrictEqual([
      { name: "Select {rowLabel}", note: "each row's, named by `rowLabel`.", role: "checkbox" },
      { holding: true, name: "3 rows", note: "", role: "status" },
    ]);
    expect(() => controlsOf("@controls\n- the row's checkbox")).toThrow(
      `ERROR @controls has a line that names no control, "- the row's checkbox": write - ROLE "NAME": what it does, or - ROLE holding "TEXT" for a status line's or an alert's text.`,
    );
    expect(component("DataTable")?.controls?.length).toBeGreaterThan(0);
  });
});

describe("the component catalogue's examples and probes", () => {
  // One TypeScript program over every example: about 3 s here, and over Vitest's 5 s on a loaded build agent.
  test(
    "every example compiles, and every prop listed is one the component takes",
    { timeout: 30_000 },
    () => {
      expect(exampleErrors(catalogue)).toBe("");
    },
  );

  test("an example that does not compile is caught", () => {
    const broken: Catalogue = {
      ...catalogue,
      components: [
        {
          example: 'import { Button } from "@basis/ui";\n\n<Button variant="huge">Go</Button>;\n',
          extends: [],
          family: "broken",
          module: "@basis/ui",
          name: "Broken",
          props: [],
          purpose: "A broken example.",
          variants: {},
        },
      ],
    };
    expect(exampleErrors(broken)).toContain("broken.tsx");
  });

  test("a prop the component does not take is caught, by its name", () => {
    const button = component("Button");
    const wrong: Catalogue = {
      ...catalogue,
      components:
        button === undefined
          ? []
          : [
              {
                ...button,
                example: undefined,
                props: [{ description: "", name: "colour", optional: true, type: "string" }],
              },
            ],
    };
    expect(exampleErrors(wrong)).toContain(
      "The catalogue lists Button's colour, which it does not take",
    );
  });
});
