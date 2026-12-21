/* MarkdownPreview: a whole Markdown document, from its h1, as MarkdownEditor's preview pane shows it. */

import { cn } from "cn";
import type { ReactElement } from "react";

import { Markdown } from "#markdown/markdown.tsx";
import type { MarkdownProps } from "#markdown/markdown.tsx";

type MarkdownPreviewProps = Pick<MarkdownProps, "className" | "content" | "diagrams">;

/** `Markdown` from `@basis/ui/markdown` at full width, with its headings from h1 and its frontmatter shown.
 *
 * @use Beside an editor of its source. Anywhere else, Markdown.
 * @see Markdown, MarkdownEditor
 */
function MarkdownPreview({ content, diagrams, className }: MarkdownPreviewProps): ReactElement {
  return (
    <div data-slot="markdown-preview" className={cn("p-4", className)}>
      <Markdown
        content={content}
        diagrams={diagrams}
        frontmatter="show"
        headingStart="h1"
        width="full"
      />
    </div>
  );
}

export { MarkdownPreview };
export type { MarkdownPreviewProps };
