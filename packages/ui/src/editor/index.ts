/* `@basis/ui/editor`: lean Monaco-based code/JSON/Markdown editor, diff viewer, and VS Code-style Markdown preview. */

export {
  CodeEditor,
  type CodeEditorProps,
  type EditorLanguage,
  type JsonSchemaConfig,
  type JsonSchemaInput,
} from "./code-editor.tsx";
export { DiffEditor, type DiffEditorProps } from "./diff-editor.tsx";
export {
  MarkdownEditor,
  type MarkdownEditorMode,
  type MarkdownEditorProps,
} from "./markdown-editor.tsx";
export {
  MarkdownPreview,
  renderMarkdownHtml,
  type MarkdownPreviewProps,
} from "./markdown-preview.tsx";
export { citrixEditorOptions, ensureMonaco, jsonDefaults, type JsonSchemaEntry } from "./monaco.ts";
export {
  getActiveInkThemeName,
  INK_DARK_THEME,
  INK_LIGHT_THEME,
  syncInkTheme,
  type InkThemeName,
} from "./theme.ts";
