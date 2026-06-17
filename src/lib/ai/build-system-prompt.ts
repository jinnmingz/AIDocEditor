import type { AiAction, DocMode } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";
import type { SettingsState } from "@/stores/useSettingsStore";

function formatGlossary(glossary: TermEntry[]): string {
  if (!glossary.length) return "";
  const lines = glossary.map((item) => `${item.source} -> ${item.target}`).join("; ");
  return `术语库映射：${lines}`;
}

function formatActionInstruction(action: AiAction): string {
  if (action === "translate") {
    return "任务：对整篇文档执行直接翻译，保持原有结构与段落顺序，不要总结或合并内容。";
  }
  return "任务：对整篇文档执行专业润色，保持原有结构与段落顺序，不要总结或合并内容。";
}

export function buildFinalSystemPrompt(params: {
  mode: DocMode;
  action: AiAction;
  additionalInstruction?: string;
  glossary?: TermEntry[];
  settings: Pick<SettingsState, "designModePrompt" | "feedbackModePrompt">;
}): string {
  const basePrompt =
    params.mode === "design" ? params.settings.designModePrompt : params.settings.feedbackModePrompt;

  const parts = [
    basePrompt.trim(),
    formatActionInstruction(params.action),
    params.additionalInstruction?.trim()
      ? `附加指令：${params.additionalInstruction.trim()}`
      : "",
    params.glossary?.length ? formatGlossary(params.glossary) : "",
  ].filter(Boolean);

  return parts.join("\n\n");
}

export function buildBulkUserPrompt(text: string, action: AiAction): string {
  const label = action === "translate" ? "翻译" : "润色";
  return `请对以下完整文档内容执行${label}，保持段落结构，仅输出处理后的正文：\n\n${text}`;
}
