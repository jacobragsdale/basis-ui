/* The component catalogue's format, `basis-ui-catalogue/2`: what catalogue.json holds, as the Zod schema `vp run docs`
 * reads it with. It imports nothing but Zod, since the docs task runs in an app, where the catalogue's builder, which
 * needs oxc's parser, is not installed. */

import { z } from "zod";

/** The modules an entry is imported from, such as `@basis/ui`, `@basis/ui/dates` or `@basis/ui/analytics`. */
const moduleName = z.string();

/** One prop: its type as written, whether it may be left out, what it does, and its default when one is declared. */
const propSchema = z.object({
  default: z.string().optional(),
  description: z.string(),
  /** The module the prop is declared in, when it is not the component's own, such as `@base-ui/react`. */
  from: z.string().optional(),
  name: z.string(),
  optional: z.boolean(),
  type: z.string(),
});

/** One variant: its options, and the one used when it is not set. */
const variantSchema = z.object({
  default: z.string().nullable(),
  options: z.array(z.string()),
});

/** A control a component renders, as a test finds it: by its role and accessible name, as
 * `getByRole("checkbox", { name: "Select all rows" })`, or, with `holding`, by the text an element of the role holds,
 * as a status line's. A name's `{braces}` stand for a prop or value it is made from, as `Select {rowLabel}`. */
const controlSchema = z.object({
  holding: z.literal(true).optional(),
  name: z.string(),
  note: z.string(),
  role: z.string(),
});

const componentSchema = z.object({
  /** The controls it renders, the `@controls` of its doc comment, which a test in the package finds by these names. */
  controls: z.array(controlSchema).optional(),
  example: z.string().optional(),
  /** Types whose props the component also takes and the catalogue does not list, such as `ComponentProps<"div">`. */
  extends: z.array(z.string()),
  /** The component's family: the file it lives in, or the file whose family a file of parts belongs to. */
  family: z.string(),
  module: moduleName,
  name: z.string(),
  props: z.array(propSchema),
  purpose: z.string(),
  /** When to use it, and what to use instead: the `@use` of its doc comment. */
  use: z.string().optional(),
  variants: z.record(z.string(), variantSchema),
  /** What goes with it from other families and modules: the `@see` of its doc comment. */
  with: z.array(z.string()).optional(),
});

/** A class's constructor or one of its methods: its signature, as `new ApiError(status: number, ...)`, and what its doc
 * comment says it does. */
const classMemberSchema = z.object({
  description: z.string(),
  signature: z.string(),
});

/** A hook, a function, a class or a constant a module exports. */
const functionSchema = z.object({
  /** A class's constructor, unless only the library makes the class. */
  construct: classMemberSchema.optional(),
  example: z.string().optional(),
  kind: z.enum(["hook", "function", "class", "constant"]),
  /** A class's public methods. */
  methods: z.array(classMemberSchema).optional(),
  module: moduleName,
  name: z.string(),
  /** A class's public properties, each with its type and what it holds. */
  properties: z.array(propSchema).optional(),
  purpose: z.string(),
  /** Its signature as the source declares it, such as `numberText(value: number, format?: NumberFormat): string`. */
  signature: z.string(),
  use: z.string().optional(),
  with: z.array(z.string()).optional(),
});

/** A named type that a component's props, a function's signature or another type refers to. */
const typeSchema = z.object({
  /** The type as written, when it is not an object of fields, such as `"minus" | "parentheses"`. */
  definition: z.string().optional(),
  /** Whether the module exports it, so an app can import it; a type that is not exported is listed for its shape. */
  exported: z.boolean(),
  /** Types whose fields it also has and the catalogue does not list. */
  extends: z.array(z.string()).optional(),
  /** Its fields, when it is an object type. */
  fields: z.array(propSchema).optional(),
  module: moduleName,
  name: z.string(),
  /** Its type parameters, as in `<Row>`. */
  parameters: z.string().optional(),
  purpose: z.string(),
});

/** A module an app imports from, and what it is for. */
const moduleSchema = z.object({
  name: moduleName,
  purpose: z.string(),
});

/** One of lucide's drawings, as `@basis/ui` exports it: under lucide-react's current name, such as
 * `TriangleExclamationPointIcon`, and its older aliases, such as `AlertTriangleIcon`. */
const iconSchema = z.object({
  aliases: z.array(z.string()),
  /** lucide's own name for the drawing, such as `triangle-exclamation-point`. */
  lucide: z.string(),
  name: z.string(),
});

/** A group of icons an agent scans for one, such as `Arrows and chevrons`. */
const iconGroupSchema = z.object({
  icons: z.array(iconSchema),
  name: z.string(),
});

const catalogueSchema = z.object({
  components: z.array(componentSchema),
  format: z.literal("basis-ui-catalogue/2"),
  functions: z.array(functionSchema),
  /** The icons `@basis/ui` exports, by group, each under its current name and its older aliases. */
  iconGroups: z.array(iconGroupSchema),
  /** Every name an icon `@basis/ui` exports is under, each a component taking an SVG element's props. */
  icons: z.array(z.string()),
  modules: z.array(moduleSchema),
  package: z.literal("@basis/ui"),
  types: z.array(typeSchema),
});

type Catalogue = z.infer<typeof catalogueSchema>;
type CatalogueClassMember = z.infer<typeof classMemberSchema>;
type CatalogueComponent = z.infer<typeof componentSchema>;
type CatalogueControl = z.infer<typeof controlSchema>;
type CatalogueFunction = z.infer<typeof functionSchema>;
type CatalogueIcon = z.infer<typeof iconSchema>;
type CatalogueIconGroup = z.infer<typeof iconGroupSchema>;
type CatalogueModule = z.infer<typeof moduleSchema>;
type CatalogueProp = z.infer<typeof propSchema>;
type CatalogueType = z.infer<typeof typeSchema>;
type CatalogueVariant = z.infer<typeof variantSchema>;

export { catalogueSchema };
export type {
  Catalogue,
  CatalogueClassMember,
  CatalogueComponent,
  CatalogueControl,
  CatalogueFunction,
  CatalogueIcon,
  CatalogueIconGroup,
  CatalogueModule,
  CatalogueProp,
  CatalogueType,
  CatalogueVariant,
};
