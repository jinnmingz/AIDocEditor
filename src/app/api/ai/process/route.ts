import { buildLocalSystemPrompt, buildLocalUserPrompt } from "@/lib/ai/local-prompts";
import { buildSystemPrompt, buildUserPrompt } from "@/lib/ai/prompts";
import { DEFAULT_TARGET_LANGUAGE } from "@/lib/ai/translation-languages";
import type { AiProcessRequest } from "@/lib/ai/types";

export const runtime = "nodejs";

const encoder = new TextEncoder();

function mockStreamText(text: string, action: AiProcessRequest["action"]): string {
  if (action === "translate") {
    return `[译] ${text}`;
  }
  return text.replace(/\s+/g, " ").trim();
}

async function streamOpenAi(
  request: AiProcessRequest,
  apiKey: string,
  baseUrl: string,
  model: string,
): Promise<ReadableStream<Uint8Array>> {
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
        {
          role: "system",
          content:
            request.scope === "local"
              ? buildLocalSystemPrompt(
                  request.action,
                  request.mode,
                  request.glossary,
                  request.targetLanguage ?? DEFAULT_TARGET_LANGUAGE,
                )
              : buildSystemPrompt(request.action, request.mode, request.glossary),
        },
        {
          role: "user",
          content:
            request.scope === "local"
              ? buildLocalUserPrompt(
                  request.text,
                  request.action,
                  request.targetLanguage ?? DEFAULT_TARGET_LANGUAGE,
                )
              : buildUserPrompt(request.text, request.action),
        },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI 请求失败: ${detail}`);
  }

  if (!response.body) {
    throw new Error("OpenAI 响应体为空");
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

function createMockStream(text: string, action: AiProcessRequest["action"]): ReadableStream<Uint8Array> {
  const output = mockStreamText(text, action);

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const chunkSize = Math.max(1, Math.floor(output.length / 24));
      for (let i = 0; i < output.length; i += chunkSize) {
        controller.enqueue(encoder.encode(output.slice(i, i + chunkSize)));
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      controller.close();
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<AiProcessRequest>;

    if (!body.text?.trim() || !body.action || !body.mode) {
      return Response.json({ error: "请求参数无效" }, { status: 400 });
    }

    const payload: AiProcessRequest = {
      text: body.text.trim(),
      action: body.action,
      mode: body.mode,
      glossary: Array.isArray(body.glossary) ? body.glossary : undefined,
      scope: body.scope === "local" ? "local" : "default",
      targetLanguage: body.targetLanguage?.trim() || DEFAULT_TARGET_LANGUAGE,
      apiKey: body.apiKey,
      apiBaseUrl: body.apiBaseUrl,
      modelName: body.modelName,
    };

    const apiKey = payload.apiKey || process.env.OPENAI_API_KEY;
    const baseUrl = (payload.apiBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
      /\/$/,
      "",
    );
    const model = payload.modelName || process.env.OPENAI_MODEL || "gpt-4o-mini";

    const stream = apiKey
      ? await streamOpenAi(payload, apiKey, baseUrl, model)
      : createMockStream(payload.text, payload.action);

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI 处理失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
