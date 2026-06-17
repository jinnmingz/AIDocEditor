export const runtime = "nodejs";

type VerifyPayload = {
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as VerifyPayload;
    const apiKey = body.apiKey || process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return Response.json({ ok: false, error: "未配置 API Key" }, { status: 400 });
    }

    const baseUrl = (body.apiBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
      /\/$/,
      "",
    );
    const model = body.modelName || process.env.OPENAI_MODEL || "gpt-4o";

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
      return Response.json(
        { ok: false, error: `API 验证失败: ${detail.slice(0, 300)}` },
        { status: 502 },
      );
    }

    return Response.json({ ok: true, model, baseUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : "API 验证失败";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
