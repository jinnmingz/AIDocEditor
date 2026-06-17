import type { AiAction } from "@/lib/ai/types";
import type { TextNodeMap } from "@/lib/editor/text-node-map";

const STRUCTURE_IRON_RULES = [
  "don't change the structure, don't summarize, translate directly.",
  "don't help me fuse and summarize, polish on the structure of my document.",
  "You MUST return ONLY a valid JSON object.",
  "Keep ALL keys exactly identical to the input — do not add, remove, rename, or reorder keys.",
  "Only modify the string VALUES (translate or polish the text).",
  "Do not wrap the JSON in markdown code fences.",
  "Do not include explanations or comments.",
].join(" ");

export function buildStructuredSystemPrompt(basePrompt: string, action: AiAction): string {
  const task =
    action === "translate"
      ? "Translate each text value directly."
      : "Polish each text value for clarity and professionalism.";

  return [basePrompt.trim(), task, STRUCTURE_IRON_RULES].filter(Boolean).join("\n\n");
}

export function buildStructuredUserPrompt(nodeMap: TextNodeMap, action: AiAction): string {
  const label = action === "translate" ? "翻译" : "润色";
  return [
    `请对以下 JSON 中每个 value 执行${label}。`,
    "必须返回相同 key 的 JSON 对象，仅修改 value 文本：",
    JSON.stringify(nodeMap, null, 2),
  ].join("\n\n");
}
