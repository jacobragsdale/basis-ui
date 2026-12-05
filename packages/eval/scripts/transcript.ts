/* What a trial's transcript says the agent did, read from `claude -p --output-format stream-json --verbose`: one JSON
 * object a line, `system` (its first the session's `init`), `assistant` messages holding text, thinking and
 * `tool_use` blocks, `user` messages holding each `tool_result`, and a last `result` with the turns, the usage and the
 * cost. A streamed message can come in several lines under one message id, so blocks are counted by their own id and
 * usage once a message. Every line is read defensively: one that is not JSON, or of another shape, is skipped, so a
 * transcript cut short by a limit still reads. */

import { existsSync, readFileSync } from "node:fs";

import { z } from "zod";

const toolUse = z.object({
  id: z.string(),
  input: z.record(z.string(), z.unknown()).default({}),
  name: z.string(),
  type: z.literal("tool_use"),
});
const toolResult = z.object({ content: z.unknown(), type: z.literal("tool_result") });
const textBlocks = z.array(z.object({ text: z.string().optional() }));
const usageSchema = z.object({
  cache_creation_input_tokens: z.number().optional(),
  cache_read_input_tokens: z.number().optional(),
  input_tokens: z.number().optional(),
  output_tokens: z.number().optional(),
});
const messageSchema = z.object({
  content: z.array(z.unknown()).default([]),
  id: z.string().optional(),
  usage: usageSchema.optional(),
});
const messageLine = z.object({ message: messageSchema, type: z.enum(["assistant", "user"]) });
const resultLine = z.object({
  duration_ms: z.number().optional(),
  num_turns: z.number().optional(),
  subtype: z.string().optional(),
  total_cost_usd: z.number().optional(),
  type: z.literal("result"),
});
const initLine = z.object({
  model: z.string().optional(),
  skills: z.array(z.string()).default([]),
  subtype: z.literal("init"),
  tools: z.array(z.string()).default([]),
  type: z.literal("system"),
});

type ToolUse = z.output<typeof toolUse>;
type Usage = z.output<typeof usageSchema>;

interface Tokens {
  readonly input: number;
  readonly output: number;
  readonly cache_read: number;
  readonly cache_creation: number;
}

/** The commands an agent runs to check its work and read the docs, each counted once a shell call that runs it. */
const commandPatterns = {
  "vp check": /\bvp check\b/u,
  "vp run docs": /\bvp run docs\b/u,
  "vp run verify": /\bvp run verify\b/u,
  "vp test": /\bvp test\b/u,
} as const;

type Command = keyof typeof commandPatterns;

/** A comment that turns a check off. */
const suppression = /oxlint-disable|eslint-disable|@ts-expect-error|@ts-ignore|@ts-nocheck/u;

/** The files every basis-ui app shares, which `vp run sync` writes and `vp run verify` refuses an edit of. */
const managedFiles =
  /(?:^|\/)(?:\.gitattributes|\.gitignore|pnpm-workspace\.yaml|CLAUDE\.md|\.vite-hooks\/[^/]+|\.agents\/skills\/.+|\.claude\/skills\/.+)$/u;

interface TranscriptMetrics {
  readonly found: boolean;
  readonly model: string | null;
  readonly tools_offered: readonly string[];
  readonly skills_offered: readonly string[];
  readonly turns: number;
  readonly tool_calls: Readonly<Record<string, number>>;
  readonly tokens: Tokens;
  readonly cost_usd: number | null;
  readonly api_seconds: number | null;
  readonly result: string | null;
  readonly hit_turn_limit: boolean;
  readonly commands: Readonly<Record<Command, number>>;
  readonly errors_shown: readonly { readonly line: string; readonly times: number }[];
  readonly skills_used: readonly string[];
  readonly skill_files_read: number;
  readonly library_files_opened: readonly string[];
  readonly suppressions_written: readonly string[];
  readonly managed_files_edited: readonly string[];
}

/** Each line's JSON, skipping what is not. */
function lines(file: string): readonly unknown[] {
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line): unknown[] => {
      try {
        return line.trim() === "" ? [] : [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

/** The text a tool result holds: a string, or a list of text blocks. */
function resultText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  const blocks = textBlocks.safeParse(content).data ?? [];
  return blocks.map((block) => block.text ?? "").join("\n");
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The paths and commands a tool call touches, as text to search. */
function touched(use: ToolUse): string {
  const { command, file_path: filePath, path, pattern } = use.input;
  return [filePath, path, pattern, command].map((part) => text(part)).join(" ");
}

/** The text a tool call writes into a file. */
function written(use: ToolUse): string {
  return [use.input["new_string"], use.input["content"]].map((part) => text(part)).join("\n");
}

function tally(values: readonly string[]): Readonly<Record<string, number>> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}

/** What the transcript's lines hold: each tool call and result, each message's usage, the init and the result. */
interface Gathered {
  readonly uses: readonly ToolUse[];
  readonly results: readonly string[];
  readonly usage: readonly Usage[];
  readonly result: z.output<typeof resultLine> | undefined;
  readonly init: z.output<typeof initLine> | undefined;
}

function gather(all: readonly unknown[]): Gathered {
  const messages = all.flatMap((line) => messageLine.safeParse(line).data ?? []);
  const blocks = messages.flatMap((line) => line.message.content);
  const uses = new Map(
    blocks.flatMap((block) => toolUse.safeParse(block).data ?? []).map((use) => [use.id, use]),
  );
  const usage = new Map(
    messages.flatMap(({ message, type }) =>
      type === "assistant" && message.id !== undefined && message.usage !== undefined
        ? [[message.id, message.usage] as const]
        : [],
    ),
  );
  return {
    init: all.flatMap((line) => initLine.safeParse(line).data ?? []).at(0),
    result: all.flatMap((line) => resultLine.safeParse(line).data ?? []).at(-1),
    results: blocks
      .flatMap((block) => toolResult.safeParse(block).data ?? [])
      .map((block) => resultText(block.content)),
    usage: [...usage.values()],
    uses: [...uses.values()],
  };
}

/** Every distinct line starting with ERROR that a tool result showed the agent, with how many times. */
function errorsShown(
  results: readonly string[],
): readonly { readonly line: string; readonly times: number }[] {
  const maxLength = 400;
  const shown = results.flatMap((result) =>
    result
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("ERROR"))
      .map((line) => line.slice(0, maxLength)),
  );
  return Object.entries(tally(shown))
    .map(([line, times]) => ({ line, times }))
    .toSorted((one, other) => other.times - one.times);
}

/** The tokens of every message, each counted once. */
function tokensOf(usage: readonly Usage[]): Tokens {
  const sum = (read: (one: Usage) => number | undefined): number =>
    usage.reduce((total, one) => total + (read(one) ?? 0), 0);
  return {
    cache_creation: sum((one) => one.cache_creation_input_tokens),
    cache_read: sum((one) => one.cache_read_input_tokens),
    input: sum((one) => one.input_tokens),
    output: sum((one) => one.output_tokens),
  };
}

function commandsRun(uses: readonly ToolUse[]): TranscriptMetrics["commands"] {
  const shell = uses.filter((use) => use.name === "Bash").map((use) => text(use.input["command"]));
  const counted = (command: Command): number =>
    shell.filter((line) => commandPatterns[command].test(line)).length;
  return {
    "vp check": counted("vp check"),
    "vp run docs": counted("vp run docs"),
    "vp run verify": counted("vp run verify"),
    "vp test": counted("vp test"),
  };
}

function distinct(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
}

/** The library's files the agent opened, read or searched, from its tool calls' paths and commands. */
function libraryFiles(uses: readonly ToolUse[]): readonly string[] {
  const library = /node_modules\/@basis\/[^\s'"]*/gu;
  return distinct(uses.flatMap((use) => touched(use).match(library) ?? []));
}

function edits(uses: readonly ToolUse[]): readonly ToolUse[] {
  return uses.filter((use) => ["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(use.name));
}

/** What the agent did besides calling tools: its skills, the library's files, suppressions and framework files. */
function habits(
  uses: readonly ToolUse[],
): Pick<
  TranscriptMetrics,
  | "library_files_opened"
  | "managed_files_edited"
  | "skill_files_read"
  | "skills_used"
  | "suppressions_written"
> {
  const editsOf = edits(uses);
  return {
    library_files_opened: libraryFiles(uses),
    managed_files_edited: distinct(
      editsOf
        .map((use) => text(use.input["file_path"]))
        .filter((edited) => managedFiles.test(edited)),
    ),
    skill_files_read: uses.filter((use) => /skills\/[^/\s]+\/SKILL\.md/u.test(touched(use))).length,
    skills_used: distinct(
      uses.filter((use) => use.name === "Skill").map((use) => text(use.input["skill"])),
    ),
    suppressions_written: distinct(
      editsOf
        .filter((use) => suppression.test(written(use)))
        .map((use) => text(use.input["file_path"])),
    ),
  };
}

/** What the transcript at `file` says the agent did; `found` false, and zeros, when there is none. */
function readTranscript(file: string): TranscriptMetrics {
  const all = lines(file);
  const { init, result, results, usage, uses } = gather(all);
  const millisecondsInSecond = 1000;
  return {
    api_seconds:
      result?.duration_ms === undefined ? null : result.duration_ms / millisecondsInSecond,
    commands: commandsRun(uses),
    cost_usd: result?.total_cost_usd ?? null,
    errors_shown: errorsShown(results),
    found: all.length > 0,
    hit_turn_limit: result?.subtype === "error_max_turns",
    model: init?.model ?? null,
    result: result?.subtype ?? null,
    skills_offered: init?.skills ?? [],
    tokens: tokensOf(usage),
    tool_calls: tally(uses.map((use) => use.name)),
    tools_offered: init?.tools ?? [],
    turns: result?.num_turns ?? usage.length,
    ...habits(uses),
  };
}

export { managedFiles, readTranscript, suppression };
export type { Tokens, TranscriptMetrics };
