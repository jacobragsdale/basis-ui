/* Splits a leading YAML frontmatter block (`--- ... ---`) from a Markdown document so callers can render metadata
 * with their own domain parser and DescriptionList while Markdown renders the body cleanly. */

/** The frontmatter text (without fence lines) and remaining Markdown body. */
interface FrontmatterSplit {
  /** Raw YAML text between the opening and closing `---` fences, or `undefined` when absent. */
  readonly frontmatter: string | undefined;
  /** The document with any leading frontmatter removed. */
  readonly body: string;
}

const frontmatterPattern = /^---[ \t]*\r?\n(?<yaml>[\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u;
const emptyFrontmatterPattern = /^---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/u;

/** Splits leading YAML frontmatter from a Markdown string without parsing YAML.
 *
 * @use When a document such as `SKILL.md` carries YAML frontmatter that the page displays in a DescriptionList above
 * Markdown.
 * @see Markdown
 */
function splitFrontmatter(content: string): FrontmatterSplit {
  const emptyMatch = emptyFrontmatterPattern.exec(content);
  if (emptyMatch !== null) {
    return { body: content.slice(emptyMatch[0].length), frontmatter: "" };
  }
  const match = frontmatterPattern.exec(content);
  if (match === null) {
    return { body: content, frontmatter: undefined };
  }
  return {
    body: content.slice(match[0].length),
    frontmatter: match.groups?.["yaml"] ?? "",
  };
}

export { splitFrontmatter };
export type { FrontmatterSplit };
