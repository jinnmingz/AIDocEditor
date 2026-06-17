import type { AiAction } from "@/lib/ai/types";
import type { TextNodeMap } from "@/lib/editor/text-node-map";

export function buildStructuredSystemPrompt(basePrompt: string, ironRulesPrompt: string): string {
  return [basePrompt.trim(), ironRulesPrompt.trim()].filter(Boolean).join("\n\n");
}

export function buildStructuredUserPrompt(
  nodeMap: TextNodeMap,
  action: AiAction,
  targetLanguage?: string,
): string {
  const label = action === "translate" ? "翻译" : "润色";
  const languageHint =
    action === "translate" && targetLanguage?.trim()
      ? `目标语言：${targetLanguage.trim()}。`
      : "";
  return [
    `请对以下 JSON 中每个 value 执行${label}。${languageHint}`,
    "必须返回相同 key 的 JSON 对象，仅修改 value 文本：",
    JSON.stringify(nodeMap, null, 2),
  ].join("\n\n");
}
