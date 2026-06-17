import type { AiAction, DocMode } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";
import { DEFAULT_TARGET_LANGUAGE } from "@/lib/ai/translation-languages";

const LOCAL_IRON_RULES = [
  "你是一个严谨的音频文档助手。你现在只需要处理用户提供的一小段文本，绝对不要进行任何多余的解释、总结或前后文生发。",
  "严禁改动结构，严禁总结，直接翻译或润色：don't change the structure, don't summarize, translate directly.",
  "如果文本中包含时间戳（如 [00:23]）或音轨标记（如 Track 1），必须 1:1 原样保留，仅对叙述性文字进行处理。",
  "仅输出处理后的文本，不要加引号、Markdown 或前后说明。",
].join("\n");

function formatGlossary(glossary: TermEntry[] | undefined): string {
  if (!glossary?.length) return "";
  const lines = glossary.map((item) => `${item.source} -> ${item.target}`).join("; ");
  return `术语库映射（必须一致）：${lines}`;
}

export function buildLocalSystemPrompt(
  action: AiAction,
  mode: DocMode,
  glossary?: TermEntry[],
  targetLanguage: string = DEFAULT_TARGET_LANGUAGE,
): string {
  const glossaryRule = formatGlossary(glossary);
  const modeHint =
    mode === "feedback"
      ? "保留反馈语气与可执行性。"
      : "保留设计文档的技术精度与生产语境。";

  if (action === "translate") {
    return [
      LOCAL_IRON_RULES,
      `任务：将用户提供的一小段文本直接翻译成${targetLanguage}。`,
      modeHint,
      glossaryRule,
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  return [
    LOCAL_IRON_RULES,
    "任务：对用户提供的一小段文本进行局部优化，提升清晰度与专业度。",
    modeHint,
    glossaryRule,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildLocalUserPrompt(
  text: string,
  action: AiAction,
  targetLanguage: string = DEFAULT_TARGET_LANGUAGE,
): string {
  const label =
    action === "translate" ? `翻译成${targetLanguage}` : "局部优化";
  return `请对以下选中文本执行${label}：\n\n${text}`;
}
