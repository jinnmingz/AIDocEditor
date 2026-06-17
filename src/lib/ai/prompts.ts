import type { AiAction, DocMode } from "./types";
import type { TermEntry } from "@/lib/terminology/types";

const IRON_RULES =
  "Don't change the structure, don't summarize, translate directly. Only output the processed text without explanations, quotes, or markdown.";

function formatGlossary(glossary: TermEntry[] | undefined): string {
  if (!glossary?.length) return "";
  const lines = glossary.map((item) => `${item.source} -> ${item.target}`).join("; ");
  return `Use the following terminology consistently: ${lines}.`;
}

export function buildSystemPrompt(
  action: AiAction,
  mode: DocMode,
  glossary?: TermEntry[],
): string {
  const glossaryRule = formatGlossary(glossary);

  if (action === "translate") {
    return [
      "You are a professional translator for game audio documentation.",
      "Translate the user's selected text directly.",
      IRON_RULES,
      glossaryRule,
      mode === "feedback"
        ? "Preserve feedback tone and actionable intent."
        : "Preserve technical specifications and design intent.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return [
    "You are a professional editor for game audio documentation.",
    "Polish the user's selected text for clarity and professionalism.",
    IRON_RULES,
    glossaryRule,
    mode === "feedback"
      ? "Keep the feedback concise, specific, and actionable."
      : "Keep design terminology precise and production-ready.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildUserPrompt(text: string, action: AiAction): string {
  const label = action === "translate" ? "Translate" : "Polish";
  return `${label} the following text:\n\n${text}`;
}
