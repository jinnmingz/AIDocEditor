import type { AiAction, AiProcessScope, DocMode } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";

export async function streamAiProcess(
  payload: {
    text: string;
    action: AiAction;
    mode: DocMode;
    glossary?: TermEntry[];
    scope?: AiProcessScope;
    targetLanguage?: string;
    apiKey?: string;
    apiBaseUrl?: string;
    modelName?: string;
  },
  onChunk: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetch("/api/ai/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorBody?.error ?? "AI 处理失败");
  }

  if (!response.body) {
    throw new Error("AI 响应为空");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    result += chunk;
    onChunk(result);
  }

  return result.trim();
}
