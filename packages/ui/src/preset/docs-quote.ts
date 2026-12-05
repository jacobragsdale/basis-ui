/* What a search's result quotes beside its name (docs-results.ts): the prop whose name or description the words were
 * found in, or the line of a page that holds the most of them, so an agent sees why it matched before printing it. */

import { bestIn, wordsOf } from "./docs-search.ts";
import type { Searchable, SearchProp } from "./docs-search.ts";

/** How close `text`'s words come to the query's: the sum, over the query's words, of each one's best closeness. */
function nearness(query: readonly string[], text: string): number {
  const words = wordsOf(text);
  return query.reduce((sum, asked) => sum + bestIn(asked, words).best, 0);
}

/** The prop of a found item whose name the query names, or, when its name and purpose do not hold every word of the
 * query, the prop whose description holds the most of them, for the result to show. */
function propFound(item: Searchable, text: string): SearchProp | undefined {
  const query = wordsOf(text);
  const named = item.props.find((prop) => nearness(query, prop.name) > 0);
  const held = [...item.nameWords, ...item.words];
  if (named !== undefined || query.every((asked) => bestIn(asked, held).best > 0)) {
    return named;
  }
  return item.props
    .map((prop) => ({ near: nearness(query, prop.description), prop }))
    .filter(({ near }) => near > 0)
    .toSorted((one, other) => other.near - one.near)[0]?.prop;
}

/** How many pairs of the query's words follow each other in `text` as in the query, as `body match` in `body_match`. */
function pairsIn(query: readonly string[], text: string): number {
  const words = wordsOf(text);
  return query
    .slice(1)
    .filter((word, index) =>
      words.some((one, at) => at > 0 && one === word && words[at - 1] === query[index]),
    ).length;
}

/** The line of a page that holds the most of the query's words, and the most of them in the query's order, for the
 * result to quote. */
function lineFound(item: Searchable, text: string): string | undefined {
  const query = wordsOf(text);
  let best: { line: string; near: number } | undefined = undefined;
  for (const line of item.lines.slice(1)) {
    const near = nearness(query, line) + pairsIn(query, line);
    if (near > (best?.near ?? 0)) {
      best = { line: line.trim().replaceAll(/\s+/gu, " "), near };
    }
  }
  return best?.line;
}

export { lineFound, propFound };
