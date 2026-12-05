/* What `vp run new` makes a page from: the operation, the names orval gives its function, hook, handler and models,
 * the route's path and the values its parameters take in the fixture, the test and the shot. */

import type { ApiOperation } from "./api-operations.ts";
import type { Schema } from "./openapi-walk.ts";
import { commentText } from "./scaffold-code.ts";
import type { ParameterKind } from "./scaffold-code.ts";
import type { NewFixture } from "./fixture-new.ts";
import type { Field, Fields } from "./scaffold-fields.ts";
import type { RecordKey } from "./scaffold-keys.ts";

type ScaffoldKind = "form" | "page" | "table";

interface PathParameter {
  /** The parameter's name in the API's path, as `security`. */
  readonly name: string;
  /** The name orval gives its argument, and the route's parameter, as `bookId` for `book_id`. */
  readonly variable: string;
  /** The value the fixture and the test give it. */
  readonly value: string;
  /** What the API declares it holds, which the page makes the route's text before the hook takes it. */
  readonly kind: ParameterKind;
  /** A choice's values, in the schema's order. */
  readonly options: readonly string[];
}

interface Scaffold {
  readonly kind: ScaffoldKind;
  /** The page's name, in kebab case, as `trade-blotter`, which names its files. */
  readonly name: string;
  /** The page's title, as `Trade blotter`. */
  readonly title: string;
  /** The page's component, as `TradeBlotterPage`. */
  readonly component: string;
  /** The route's path, as `/trade-blotter/$book`. */
  readonly routePath: string;
  /** The route's path with each parameter's value, as `/trade-blotter/RATES`, which the test and the shot open. */
  readonly openPath: string;
  readonly parameters: readonly PathParameter[];
  readonly operation: ApiOperation;
  readonly document: Schema;
  /** The generated request function, hook and MSW handler, as `conventions`, `useConventions` and
   * `getConventionsMockHandler`. */
  readonly client: { readonly call: string; readonly hook: string; readonly handler: string };
  /** The type of a row, of the detail or of the form's body: the model's name, or a type derived from the call. */
  readonly model: { readonly name: string; readonly derived: boolean };
  readonly fields: Fields;
  /** The fixture of the operation's success the test answers with: one in `fixtures/`, or one made from the schema. */
  readonly fixture: NewFixture;
  /** A form's refusal, where its operation declares a 422: the problem, from a fixture of it or made from the schema,
   * and the generated handler that answers with it, as `getBookTradeMockHandler422`. */
  readonly refusal: { readonly fixture: NewFixture; readonly handler: string } | undefined;
  /** What names the record: a table's row key, or the identifier a page's or an edit form's title carries. */
  readonly key: RecordKey | undefined;
  /** The record an edit form opens on, for a PATCH or a PUT of one: none for a form that makes a new one. */
  readonly resource: Resource | undefined;
}

/** The record an edit form opens on: what the GET that reads it answers, and the fixture that answers it. */
interface Resource {
  /** The GET that reads the record, as `trade` for `GET /trades/{trade_id}`. */
  readonly operation: ApiOperation;
  readonly client: { readonly call: string; readonly hook: string; readonly handler: string };
  readonly model: { readonly name: string; readonly derived: boolean };
  readonly fields: Fields;
  /** The GET's path parameters, with the values the form's own take. */
  readonly parameters: readonly PathParameter[];
  /** The fixture of the record the page opens on: one in `fixtures/` that answers the GET, or one made from its schema,
   * which vp run new writes as `file`. */
  readonly fixture: NewFixture;
  readonly file: string;
  /** The body's field that names the version of the record the form opened on, as `version` or `etag`, which the form
   * holds out of sight and sends back as it read it, so the API can refuse a change made on an older one. */
  readonly version: Field | undefined;
}

/** The files a scaffold writes, by their names from the app's root. */
function filesOf(scaffold: Pick<Scaffold, "name">): {
  readonly page: string;
  readonly test: string;
  readonly fixture: string;
} {
  return {
    fixture: `fixtures/${scaffold.name}.json`,
    page: `src/pages/${scaffold.name}.tsx`,
    test: `src/pages/${scaffold.name}.test.ts`,
  };
}

/** The opening comment of a file a scaffold writes, wrapped to the line. */
function opening(text: string): string {
  const width = 116;
  const lines = [""];
  for (const word of commentText(text).split(/\s+/u)) {
    const line = lines.at(-1) ?? "";
    if (line !== "" && line.length + word.length + 1 > width) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = line === "" ? word : `${line} ${word}`;
    }
  }
  return `/* ${lines.join("\n * ")} */`;
}

/** What the page's comment says of the fields it left out. */
function skippedNote({ fields }: Pick<Scaffold, "fields">): string {
  const { skipped } = fields;
  if (skipped.length === 0) {
    return "";
  }
  return ` It leaves out ${skipped.join(", ")}, which ${skipped.length === 1 ? "holds" : "hold"} an object or a list: lay ${skipped.length === 1 ? "it" : "them"} out by hand.`;
}

export { filesOf, opening, skippedNote };
export type { PathParameter, Resource, Scaffold, ScaffoldKind };
