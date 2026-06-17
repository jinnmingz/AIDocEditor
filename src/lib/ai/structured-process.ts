import type { AiAction, DocMode } from "@/lib/ai/types";
import type { TextNodeMap } from "@/lib/editor/text-node-map";
import type { TermEntry } from "@/lib/terminology/types";

export type StructuredProcessRequest = {
  nodeMap: TextNodeMap;
  action: AiAction;
  mode: DocMode;
  systemPrompt: string;
  glossary?: TermEntry[];
  targetLanguage?: string;
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};

export async function requestStructuredNodeTranslation(
  payload: StructuredProcessRequest,
  signal?: AbortSignal,
): Promise<TextNodeMap> {
  const response = await fetch("/api/ai/structured-process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorBody?.error ?? "结构化文档处理失败");
  }

  const data = (await response.json()) as { nodeMap?: TextNodeMap };
  if (!data.nodeMap || typeof data.nodeMap !== "object") {
    throw new Error("AI 未返回有效的 nodeMap");
  }

  return data.nodeMap;
}
