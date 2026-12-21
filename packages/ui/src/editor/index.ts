/* `@basis/ui/editor`: Monaco editors for code, JSON and Markdown, a diff viewer and a Markdown preview. The app installs
 * `monaco-editor` itself. */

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
export { MarkdownPreview, type MarkdownPreviewProps } from "./markdown-preview.tsx";
export { citrixEditorOptions, ensureMonaco, jsonDefaults, type JsonSchemaEntry } from "./monaco.ts";
export {
  getActiveInkThemeName,
  INK_DARK_THEME,
  INK_LIGHT_THEME,
  syncInkTheme,
  type InkThemeName,
} from "./theme.ts";
