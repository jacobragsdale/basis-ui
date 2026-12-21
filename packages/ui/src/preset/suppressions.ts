/* Comments that turn a check off, for the lint rule basis/no-suppressions (lint-plugin.ts). An app turns off a lint
 * rule only where `suppressible` allows, and hides no type error: `@ts-expect-error`, `@ts-ignore` and `@ts-nocheck`
 * are refused everywhere. */

/** The rules an app may turn off, each in the files of the folder it names from the app's root: the barrel files that
 * re-export the generated client, src/api/client.ts and src/api/mocks.ts, whose surface changes on every pull. */
const suppressible: Readonly<Record<string, string>> = { "oxc/no-barrel-file": "src/api/" };

/** The allowlist in words, for the messages. */
const allowedText = Object.entries(suppressible)
  .map(([rule, folder]) => `${rule} in ${folder.replace(/\/$/u, "")}`)
  .join(" and ");

/** A comment that turns a check off: its directive, as `oxlint-disable-next-line` or `@ts-expect-error`, and the
 * rules a lint directive names, none for every rule. */
interface Suppression {
  readonly directive: string;
  readonly rules: readonly string[];
}

const lintDirective =
  /^\s*(?<directive>(?:eslint|oxlint)-disable(?:-next-line|-line)?)(?=\s|$)(?<rest>.*)$/su;
/* At the start of any line of the comment, after its stars: TypeScript reads a block comment's last line, and
 * `@ts-nocheck` on any line of one. */
const typeDirective = /^[\s*/]*(?<directive>@ts-(?:expect-error|ignore|nocheck))(?![\w-])/mu;

/** The suppression a comment's text, without its `//` or `/* *\/`, holds, if it holds one. */
function suppressionIn(comment: string): Suppression | undefined {
  const type = typeDirective.exec(comment)?.groups;
  if (type !== undefined) {
    return { directive: type["directive"] ?? "", rules: [] };
  }
  const lint = lintDirective.exec(comment)?.groups;
  if (lint === undefined) {
    return undefined;
  }
  const [named = ""] = (lint["rest"] ?? "").split("--", 1);
  return {
    directive: lint["directive"] ?? "",
    rules: named.split(/[\s,]+/u).filter((rule) => rule !== ""),
  };
}

/** Whether `file`, a path from the app's root or an absolute one, is in `folder`. */
function inFolder(file: string, folder: string): boolean {
  return `/${file.replaceAll("\\", "/")}`.includes(`/${folder}`);
}

/** The rules `suppression` turns off that `file` may not, or every rule for a directive that names none. */
function refusedRules(suppression: Suppression, file: string): readonly string[] {
  return suppression.rules.filter((rule) => {
    const folder = suppressible[rule];
    return folder === undefined || !inFolder(file, folder);
  });
}

/** The one line for `suppression` in `file`, when the app may not write it. */
function refusal(suppression: Suppression, file: string): string | undefined {
  const { directive, rules } = suppression;
  if (directive.startsWith("@ts-")) {
    return `ERROR ${directive} hides a type error, and an app hides none: remove it and fix the type the compiler names, parsing a value of unknown shape with a zod schema rather than asserting its type.`;
  }
  const refused = refusedRules(suppression, file);
  if (rules.length > 0 && refused.length === 0) {
    return undefined;
  }
  const what = rules.length === 0 ? "every rule" : refused.join(", ");
  return `ERROR ${directive} turns off ${what}, and an app turns off no rule but ${allowedText}: remove the comment and fix what the rule reports, as its ERROR line says.`;
}

export { refusal, suppressionIn };
