export const runtime = "nodejs";

import {
  requireApiKey,
  resolveApiBaseUrl,
  resolveModelName,
} from "@/lib/ai/resolve-api-credentials";

type VerifyPayload = {
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as VerifyPayload;
    const apiKey = requireApiKey(body.apiKey);
    const baseUrl = resolveApiBaseUrl(body.apiBaseUrl);
    const model = resolveModelName(body.modelName);

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 8,
        messages: [{ role: "user", content: "ping" }],
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      let message = detail.trim();
      try {
        const parsed = JSON.parse(detail) as {
          error?: { message?: string; code?: string | number };
          message?: string;
        };
        message =
          parsed.error?.message ??
          parsed.message ??
          (parsed.error?.code ? `错误码 ${parsed.error.code}` : message);
      } catch {
        // keep raw text
      }
      return Response.json(
        { ok: false, error: message || `HTTP ${response.status}` },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = data.choices?.[0]?.message?.content?.trim();

    return Response.json({ ok: true, model, baseUrl, reply });
  } catch (error) {
    const message = error instanceof Error ? error.message : "API 验证失败";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
