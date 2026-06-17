import type { AiAction, DocMode } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";

export type BulkProcessRequest = {
  text: string;
  action: AiAction;
  mode: DocMode;
  systemPrompt: string;
  glossary?: TermEntry[];
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};

export async function streamBulkAiProcess(
  payload: BulkProcessRequest,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const response = await fetch("/api/ai/bulk-process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorBody?.error ?? "文档处理失败");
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

export async function mockBulkAiProcess(
  text: string,
  action: AiAction,
  onChunk: (chunk: string) => void,
): Promise<string> {
  const output = action === "translate" ? `[译] ${text}` : text.replace(/\s+/g, " ").trim();
  const chunkSize = Math.max(1, Math.floor(output.length / 32));
  let result = "";

  for (let i = 0; i < output.length; i += chunkSize) {
    result = output.slice(0, i + chunkSize);
    onChunk(result);
    await new Promise((resolve) => setTimeout(resolve, 40));
  }

  onChunk(output);
  return output;
}
