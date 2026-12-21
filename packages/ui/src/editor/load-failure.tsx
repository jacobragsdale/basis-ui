/* What CodeEditor and DiffEditor show in Monaco's place when it does not load. */

import type { ReactElement } from "react";

import { Alert, AlertAction, AlertTitle } from "#components/alert.tsx";
import { Button } from "#components/button.tsx";

interface LoadFailureProps {
  /** The editor's texts, side by side, each with the name a screen reader reads. */
  readonly texts: readonly { readonly name: string; readonly text: string }[];
  readonly height: string;
  readonly onRetry: () => void;
}

/** The text an editor could not show, to read, with a button that loads the editor again. */
function LoadFailure({ texts, height, onRetry }: LoadFailureProps): ReactElement {
  return (
    <div
      data-slot="editor-load-failure"
      className="flex h-(--editor-height) min-h-0 flex-col"
      style={{ "--editor-height": height }}
    >
      <Alert variant="destructive" appearance="quiet" className="m-2 w-auto">
        <AlertTitle>The editor did not load, so this text is read-only.</AlertTitle>
        <AlertAction className="top-1">
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </AlertAction>
      </Alert>
      <div className="grid min-h-0 flex-1 auto-cols-fr grid-flow-col divide-x divide-border">
        {texts.map(({ name, text }) => (
          <figure key={name} aria-label={name} className="min-h-0 overflow-auto">
            <pre className="p-2 font-mono text-xs">{text}</pre>
          </figure>
        ))}
      </div>
    </div>
  );
}

export { LoadFailure };
