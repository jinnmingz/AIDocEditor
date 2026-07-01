import type { BulkProcessRequest } from "@/lib/ai/bulk-process";
import { buildBulkUserPrompt } from "@/lib/ai/build-system-prompt";
import {
  requireApiKey,
  resolveApiBaseUrl,
  resolveModelName,
} from "@/lib/ai/resolve-api-credentials";

export const runtime = "nodejs";
export const maxDuration = 60;

const encoder = new TextEncoder();

async function streamChatCompletion(
  request: BulkProcessRequest,
): Promise<ReadableStream<Uint8Array>> {
  const apiKey = requireApiKey(request.apiKey);
  const baseUrl = resolveApiBaseUrl(request.apiBaseUrl);
  const model = resolveModelName(request.modelName);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      stream: true,
      messages: [
        { role: "system", content: request.systemPrompt },
        { role: "user", content: buildBulkUserPrompt(request.text, request.action) },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`模型请求失败: ${detail}`);
  }

  if (!response.body) {
    throw new Error("模型响应体为空");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;

          const data = trimmed.slice(5).trim();
          if (data === "[DONE]") {
            controller.close();
            return;
          }

          try {
            const parsed = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              controller.enqueue(encoder.encode(content));
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<BulkProcessRequest>;

    if (!body.text?.trim() || !body.action || !body.mode || !body.systemPrompt?.trim()) {
      return Response.json({ error: "请求参数无效" }, { status: 400 });
    }

    const payload: BulkProcessRequest = {
      text: body.text.trim(),
      action: body.action,
      mode: body.mode,
      systemPrompt: body.systemPrompt.trim(),
      glossary: Array.isArray(body.glossary) ? body.glossary : undefined,
      apiKey: body.apiKey,
      apiBaseUrl: body.apiBaseUrl,
      modelName: body.modelName,
    };

    const stream = await streamChatCompletion(payload);

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "文档处理失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
