/* What the catalogue lists of a class beyond its signature, so an agent reads `ApiError`'s `status` and `problem` from
 * `vp run docs ApiError` rather than from the package's declaration files: its public properties, each with its type
 * and doc comment, its constructor, unless its doc comment says `@internal`, as for an error only the library throws,
 * and its public methods. Private and `#` members are left out, and the types each member names are recorded, so the
 * catalogue defines them. */

import { child, children, docComment, nameOf, summary, text } from "./ast.ts";
import type { Node, ParsedFile } from "./ast.ts";
import type { CatalogueClassMember, CatalogueProp } from "./format.ts";
import { recordReferences } from "./references.ts";
import type { References } from "./references.ts";

/** A class's members as the catalogue lists them. */
interface ClassMembers {
  readonly properties?: CatalogueProp[];
  readonly construct?: CatalogueClassMember;
  readonly methods?: CatalogueClassMember[];
}

/** Where a class is declared, and where the types its members name are recorded. */
interface ClassSource {
  readonly name: string;
  readonly file: ParsedFile;
  readonly references: References;
}

/** Whether a member is one an app can reach: neither `private`, `protected` nor a `#` name. */
function isPublic(member: Node): boolean {
  const { accessibility } = member;
  return (
    child(member, "key")?.type !== "PrivateIdentifier" &&
    accessibility !== "private" &&
    accessibility !== "protected"
  );
}

/** The written type of a property or parameter, recording the types it names, or `unknown` when it has none. */
function typeOf(source: ClassSource, node: Node | undefined): string {
  const written = child(child(node, "typeAnnotation"), "typeAnnotation");
  if (written === undefined) {
    return "unknown";
  }
  recordReferences(source.file, written, source.references);
  return text(source.file, written);
}

/** A property, declared in the class's body or by a constructor's parameter, as `public readonly status: number`. */
function propertyOf(source: ClassSource, member: Node, doc: string): CatalogueProp | undefined {
  const name = nameOf(child(member, "key")) ?? nameOf(member);
  if (name === undefined) {
    return undefined;
  }
  return {
    description: summary(doc),
    name: member["static"] === true ? `static ${name}` : name,
    optional: member["optional"] === true,
    type: typeOf(source, member),
  };
}

/** A method's or the constructor's parameters and return type, as written, recording the types they name. */
function parametersOf(source: ClassSource, fn: Node | undefined): string {
  const params = children(fn, "params").map((param) => {
    const inner = param.type === "TSParameterProperty" ? child(param, "parameter") : param;
    if (inner !== undefined) {
      typeOf(source, inner);
    }
    return text(source.file, inner ?? param).replaceAll(
      /^(?:public|readonly|private|protected)\s+/gu,
      "",
    );
  });
  const returned = child(child(fn, "returnType"), "typeAnnotation");
  if (returned !== undefined) {
    recordReferences(source.file, returned, source.references);
  }
  return `(${params.join(", ")})${returned === undefined ? "" : `: ${text(source.file, returned)}`}`;
}

/** The properties a constructor declares by its parameters, as `constructor(public readonly status: number)`. */
function parameterProperties(source: ClassSource, constructor: Node): CatalogueProp[] {
  return children(child(constructor, "value"), "params").flatMap((param) => {
    const inner = child(param, "parameter");
    const property =
      param.type === "TSParameterProperty" && isPublic(param) && inner !== undefined
        ? propertyOf(source, inner, "")
        : undefined;
    return property === undefined ? [] : [property];
  });
}

/** A method's entry, as `static parse(text: string): Money`, with its doc comment's summary. */
function methodOf(source: ClassSource, member: Node): CatalogueClassMember | undefined {
  const name = nameOf(child(member, "key"));
  if (name === undefined) {
    return undefined;
  }
  const { kind } = member;
  const prefix = [
    member["static"] === true ? "static " : "",
    kind === "get" || kind === "set" ? `${kind} ` : "",
  ];
  return {
    description: summary(docComment(source.file, member)),
    signature: `${prefix.join("")}${name}${parametersOf(source, child(member, "value"))}`,
  };
}

/** The class's constructor, as `new ApiError(status: number, ...)`, or nothing when it has none of its own or its doc
 * comment marks it `@internal`, as one only the library calls. */
function constructorOf(
  source: ClassSource,
  constructor: Node | undefined,
): CatalogueClassMember | undefined {
  const doc = constructor === undefined ? "" : docComment(source.file, constructor);
  if (constructor === undefined || /^@internal\b/mu.test(doc)) {
    return undefined;
  }
  return {
    description: summary(doc),
    signature: `new ${source.name}${parametersOf(source, child(constructor, "value"))}`,
  };
}

/** The public members of the class `declaration`, as the catalogue lists them. */
function classMembers(source: ClassSource, declaration: Node): ClassMembers {
  const members = children(child(declaration, "body"), "body").filter((member) => isPublic(member));
  const constructor = members.find((member) => member["kind"] === "constructor");
  const properties = [
    ...members.flatMap((member) => {
      const property =
        member.type === "PropertyDefinition"
          ? propertyOf(source, member, docComment(source.file, member))
          : undefined;
      return property === undefined ? [] : [property];
    }),
    ...(constructor === undefined ? [] : parameterProperties(source, constructor)),
  ];
  const methods = members.flatMap((member) => {
    const method =
      member.type === "MethodDefinition" && member["kind"] !== "constructor"
        ? methodOf(source, member)
        : undefined;
    return method === undefined ? [] : [method];
  });
  const construct = constructorOf(source, constructor);
  return {
    ...(properties.length === 0 ? {} : { properties }),
    ...(construct === undefined ? {} : { construct }),
    ...(methods.length === 0 ? {} : { methods }),
  };
}

export { classMembers };
export type { ClassMembers };
