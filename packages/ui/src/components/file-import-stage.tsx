/* FileImport's stages, each drawn inside the one element FileImport keeps round them: waiting for a file, with what
 * became of the last one; reading it; and its preview, with the buttons that import it or choose another. The import
 * button stays focusable while it waits, so the focus stays on it as it disables itself. */

import type { ReactElement } from "react";

import { CircleCheckIcon } from "#vendor/lucide/circle-check.tsx";
import { OctagonXIcon } from "#vendor/lucide/octagon-x.tsx";

import { Alert, AlertDescription, AlertTitle } from "./alert.tsx";
import { Button } from "./button.tsx";
import { ErrorAlert } from "./error-alert.tsx";
import { FileImportDrop } from "./file-import-drop.tsx";
import { FileImportPreview } from "./file-import-preview.tsx";
import { rowsText } from "./file-import-state.ts";
import type { ImportStage } from "./file-import-state.ts";
import { Spinner } from "./spinner.tsx";

/** What happened to the last file: refused, with the reason, or imported. */
function Notice({
  refused,
  imported,
}: {
  readonly refused: string | undefined;
  readonly imported: string | undefined;
}): ReactElement | null {
  if (refused !== undefined) {
    return (
      <Alert variant="destructive">
        <OctagonXIcon />
        <AlertTitle>The file was not imported</AlertTitle>
        <AlertDescription>{refused}</AlertDescription>
      </Alert>
    );
  }
  return imported === undefined ? null : (
    <Alert variant="success">
      <CircleCheckIcon />
      <AlertTitle>{imported}</AlertTitle>
    </Alert>
  );
}

/** Why the sheet the user chose cannot be imported, beside the sheet still previewed. */
function SheetRefused({ reason }: { readonly reason: string | undefined }): ReactElement | null {
  return reason === undefined ? null : (
    <Alert variant="destructive">
      <OctagonXIcon />
      <AlertTitle>That sheet cannot be imported</AlertTitle>
      <AlertDescription>{reason}</AlertDescription>
    </Alert>
  );
}

/** What shows while a file is read and checked. */
function Reading({ fileName }: { readonly fileName: string }): ReactElement {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner aria-label={`Reading ${fileName}`} />
      {`Reading ${fileName}…`}
    </div>
  );
}

/** The preview's buttons: import the valid rows, or go back for another file. */
function PreviewActions({
  valid,
  importing,
  switching,
  onImport,
  onCancel,
}: {
  readonly valid: number;
  readonly importing: boolean;
  /** Whether another sheet is being read, whose rows will replace those shown. */
  readonly switching: boolean;
  readonly onImport: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Focusable while it waits, so the focus stays on it as it disables itself. */}
      <Button
        disabled={valid === 0 || importing || switching}
        focusableWhenDisabled
        onClick={onImport}
      >
        {importing ? <Spinner data-icon="inline-start" aria-label="Importing" /> : null}
        {`Import ${rowsText(valid)}`}
      </Button>
      <Button variant="outline" disabled={importing} onClick={onCancel}>
        Choose another file
      </Button>
    </div>
  );
}

/** A file read, previewed, and the buttons that import it or choose another. */
function Previewing<TRow>({
  stage,
  headerOf,
  rowCap,
  onImport,
  onCancel,
  onSheet,
}: {
  readonly stage: Extract<ImportStage<TRow>, { readonly stage: "previewing" }>;
  readonly headerOf: (key: string) => string;
  readonly rowCap: number;
  readonly onImport: () => void;
  readonly onCancel: () => void;
  readonly onSheet: (sheet: string) => void;
}): ReactElement {
  return (
    <>
      <FileImportPreview
        check={stage.check}
        headerOf={headerOf}
        rowCap={rowCap}
        importing={stage.importing || stage.switching}
        onSheet={onSheet}
      />
      <SheetRefused reason={stage.sheetRefused} />
      <ErrorAlert error={stage.error} />
      <PreviewActions
        valid={stage.check.valid.length}
        importing={stage.importing}
        switching={stage.switching}
        onImport={onImport}
        onCancel={onCancel}
      />
    </>
  );
}

/** Waiting for a file: what became of the last one, and the drop zone. */
function Choosing({
  stage,
  title,
  limits,
  onFile,
  onFiles,
}: {
  readonly stage: Extract<ImportStage<unknown>, { readonly stage: "choosing" }>;
  readonly title: string;
  readonly limits: string;
  readonly onFile: (file: File) => void;
  readonly onFiles: (count: number) => void;
}): ReactElement {
  return (
    <>
      <Notice refused={stage.refused} imported={stage.imported} />
      <FileImportDrop title={title} limits={limits} onFile={onFile} onFiles={onFiles} />
    </>
  );
}

/** The stage the import is in. */
function Stage<TRow>({
  stage,
  headerOf,
  rowCap,
  title,
  limits,
  onRead,
  onConfirm,
  onChoose,
  onSheet,
}: {
  readonly stage: ImportStage<TRow>;
  readonly headerOf: (key: string) => string;
  readonly rowCap: number;
  readonly title: string;
  readonly limits: string;
  readonly onRead: (file: File) => void;
  readonly onConfirm: () => void;
  readonly onChoose: (refused?: string) => void;
  readonly onSheet: (sheet: string) => void;
}): ReactElement {
  if (stage.stage === "reading") {
    return <Reading fileName={stage.fileName} />;
  }
  if (stage.stage === "previewing") {
    return (
      <Previewing
        stage={stage}
        headerOf={headerOf}
        rowCap={rowCap}
        onImport={onConfirm}
        onCancel={() => {
          onChoose();
        }}
        onSheet={onSheet}
      />
    );
  }
  return (
    <Choosing
      stage={stage}
      title={title}
      limits={limits}
      onFile={onRead}
      onFiles={(count) => {
        onChoose(`${String(count)} files were dropped. Drop one file at a time.`);
      }}
    />
  );
}

export { Stage };
