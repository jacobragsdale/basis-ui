/* A list of identifiers pasted into a SecurityPicker that chooses several: each read as a CUSIP, an ISIN or a SEDOL
 * and checked, each that reads searched for, and the first security each search finds added, with a line for each
 * identifier that does not read or finds nothing. A paste of one identifier is typed as usual. */

import { parseSecurityIdentifier } from "#securities/security-identifier.ts";
import type {
  SecurityIdentifierKind,
  SecurityIdentifierOf,
} from "#securities/security-identifier.ts";

/** The most identifiers one paste looks up, so a sheet pasted by mistake does not send thousands of searches. */
const pasteLimit = 200;

/** The identifiers in pasted text: its words, split at spaces, new lines, commas, semicolons and tabs. */
function identifiersIn(text: string): readonly string[] {
  return text.split(/[\s,;]+/u).filter((word) => word !== "");
}

/** What a paste found: the securities to add, each once, and a line for each identifier that adds none. */
interface PasteResult<TItem> {
  readonly found: readonly TItem[];
  readonly problems: readonly string[];
}

interface PasteLookup<TItem, TKind extends SecurityIdentifierKind> {
  readonly words: readonly string[];
  /** The kinds each word is read as; all three unless set. */
  readonly kinds?: readonly TKind[] | undefined;
  readonly search: (
    identifier: SecurityIdentifierOf<TKind>,
    signal: AbortSignal,
  ) => Promise<readonly TItem[]>;
  readonly itemKey: (item: TItem) => string;
  readonly signal: AbortSignal;
}

/** One word's security, or why it adds none. */
async function lookUp<TItem, TKind extends SecurityIdentifierKind>(
  word: string,
  { kinds, search, signal }: Pick<PasteLookup<TItem, TKind>, "kinds" | "search" | "signal">,
): Promise<{ readonly item: TItem } | { readonly problem: string }> {
  const reading = parseSecurityIdentifier(word, kinds);
  if (!reading.ok) {
    return { problem: reading.reason };
  }
  const [item] = await search(reading.value, signal);
  return item === undefined ? { problem: `${word} matched no security.` } : { item };
}

/** How many of a paste's searches run at once, so a long list does not send them all together. */
const pasteSearches = 6;

/** Each item through `run`, at most `limit` at a time, the results in the items' order. */
async function eachLimited<TIn, TOut>(
  items: readonly TIn[],
  limit: number,
  run: (item: TIn) => Promise<TOut>,
): Promise<TOut[]> {
  const results: TOut[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index];
      if (item !== undefined) {
        // oxlint-disable-next-line no-await-in-loop -- each worker runs its searches one after another, by design.
        results[index] = await run(item);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Looks up each pasted word, at most `pasteLimit` and `pasteSearches` at a time, and gathers the securities found,
 * each once, in the order pasted. */
async function lookUpPasted<TItem, TKind extends SecurityIdentifierKind>({
  words,
  itemKey,
  ...lookup
}: PasteLookup<TItem, TKind>): Promise<PasteResult<TItem>> {
  const looked = await eachLimited(words.slice(0, pasteLimit), pasteSearches, async (word) =>
    lookUp(word, lookup),
  );
  const seen = new Set<string>();
  const found = looked.flatMap((result) => {
    if (!("item" in result) || seen.has(itemKey(result.item))) {
      return [];
    }
    seen.add(itemKey(result.item));
    return [result.item];
  });
  const over =
    words.length > pasteLimit ? [`Only the first ${String(pasteLimit)} were looked up.`] : [];
  return {
    found,
    problems: [
      ...looked.flatMap((result) => ("problem" in result ? [result.problem] : [])),
      ...over,
    ],
  };
}

/** What the status line says of a paste: how many it added, and why the rest added none. */
function pasteSummary(added: number, { problems }: Pick<PasteResult<unknown>, "problems">): string {
  const count = `Added ${String(added)} ${added === 1 ? "security" : "securities"}.`;
  return problems.length === 0 ? count : `${count} ${problems.join(" ")}`;
}

export { identifiersIn, lookUpPasted, pasteLimit, pasteSearches, pasteSummary };
export type { PasteResult };
