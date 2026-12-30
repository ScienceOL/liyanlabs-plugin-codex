import type { CodexThreadItem } from "./contractTypes";

export const TRACE_GROUP_THRESHOLD = 4;

export type TurnRenderSegment =
  | { kind: "item"; item: CodexThreadItem }
  | { kind: "trace_group"; id: string; items: CodexThreadItem[] };

export function isPrimaryConversationItem(item: CodexThreadItem): boolean {
  return (
    item.type === "user_message" ||
    item.type === "agent_message" ||
    item.type === "error"
  );
}

export function groupTurnItems(
  items: readonly CodexThreadItem[],
): TurnRenderSegment[] {
  const segments: TurnRenderSegment[] = [];
  let run: CodexThreadItem[] = [];

  const flushRun = () => {
    if (run.length === 0) return;
    if (run.length >= TRACE_GROUP_THRESHOLD) {
      segments.push({
        kind: "trace_group",
        id: `group-${run[0]!.id}-${run.length}`,
        items: run,
      });
    } else {
      for (const entry of run) {
        segments.push({ kind: "item", item: entry });
      }
    }
    run = [];
  };

  for (const item of items) {
    if (isPrimaryConversationItem(item)) {
      flushRun();
      segments.push({ kind: "item", item });
    } else {
      run.push(item);
    }
  }
  flushRun();
  return segments;
}

export function singleLinePreview(
  text: string | undefined,
  maxChars = 120,
): string {
  if (!text) return "";
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, maxChars - 1)}…`;
}

export function extractToolArgumentPreview(argumentsVal: unknown): string {
  if (argumentsVal === undefined || argumentsVal === null) return "";
  let record: Record<string, unknown> | null = null;
  if (typeof argumentsVal === "string") {
    const trimmed = argumentsVal.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          record = parsed as Record<string, unknown>;
        }
      } catch {
        return singleLinePreview(trimmed, 80);
      }
    } else {
      return singleLinePreview(trimmed, 80);
    }
  } else if (typeof argumentsVal === "object" && !Array.isArray(argumentsVal)) {
    record = argumentsVal as Record<string, unknown>;
  }
  if (!record) return "";
  const preferredKeys = [
    "title",
    "cmd",
    "command",
    "path",
    "file_path",
    "filePath",
    "file",
    "query",
    "pattern",
    "url",
    "prompt",
    "description",
  ];
  for (const key of preferredKeys) {
    const val = record[key];
    if (typeof val === "string" && val.trim()) {
      return singleLinePreview(val, 80);
    }
  }
  return "";
}

export function formatStructuredDetail(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return value;
      }
    }
    return value;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export interface TraceGroupCounts {
  total: number;
  commands: number;
  files: number;
  tools: number;
  reasoning: number;
  plans: number;
}

export function summarizeTraceGroupCounts(
  items: readonly CodexThreadItem[],
): TraceGroupCounts {
  const counts: TraceGroupCounts = {
    total: items.length,
    commands: 0,
    files: 0,
    tools: 0,
    reasoning: 0,
    plans: 0,
  };
  for (const item of items) {
    if (item.type === "command") counts.commands++;
    else if (item.type === "file_change") counts.files++;
    else if (item.type === "reasoning") counts.reasoning++;
    else if (item.type === "plan") counts.plans++;
    else counts.tools++;
  }
  return counts;
}

export interface TraceGroupLabels {
  commandsCountLabel: string;
  filesCountLabel: string;
  toolsCountLabel: string;
  reasoningCountLabel: string;
  plansCountLabel: string;
}

export function formatTraceGroupSummary(
  items: readonly CodexThreadItem[],
  labels: TraceGroupLabels,
): string {
  const counts = summarizeTraceGroupCounts(items);
  const parts: string[] = [];
  if (counts.commands > 0) parts.push(`${counts.commands} ${labels.commandsCountLabel}`);
  if (counts.files > 0) parts.push(`${counts.files} ${labels.filesCountLabel}`);
  if (counts.tools > 0) parts.push(`${counts.tools} ${labels.toolsCountLabel}`);
  if (counts.reasoning > 0) parts.push(`${counts.reasoning} ${labels.reasoningCountLabel}`);
  if (counts.plans > 0) parts.push(`${counts.plans} ${labels.plansCountLabel}`);
  return parts.join(" · ");
}
