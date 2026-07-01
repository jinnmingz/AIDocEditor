import type { StructuredProcessRequest } from "@/lib/ai/structured-process";
import { buildStructuredUserPrompt } from "@/lib/ai/structured-prompt";
import { mockTranslateNodeMap, parseTranslatedNodeMap } from "@/lib/editor/text-node-map";

export const runtime = "nodejs";
export const maxDuration = 60;

async function requestChatJson(request: StructuredProcessRequest): Promise<string> {
  const apiKey = request.apiKey || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("未配置 API Key");
  }

  const baseUrl = (request.apiBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
    /\/$/,
    "",
  );
  const model = request.modelName || process.env.OPENAI_MODEL || "gpt-4o";

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      messages: [
        { role: "system", content: request.systemPrompt },
        {
          role: "user",
          content: buildStructuredUserPrompt(request.nodeMap, request.action, request.targetLanguage),
        },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`模型请求失败: ${detail}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content?.trim()) {
    throw new Error("模型返回内容为空");
  }

  return content;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<StructuredProcessRequest>;

    if (!body.nodeMap || typeof body.nodeMap !== "object" || !body.action || !body.mode || !body.systemPrompt) {
      return Response.json({ error: "请求参数无效" }, { status: 400 });
    }

    const keys = Object.keys(body.nodeMap);
    if (!keys.length) {
      return Response.json({ error: "nodeMap 为空" }, { status: 400 });
    }

    const payload: StructuredProcessRequest = {
      nodeMap: body.nodeMap,
      action: body.action,
      mode: body.mode,
      systemPrompt: body.systemPrompt.trim(),
      glossary: Array.isArray(body.glossary) ? body.glossary : undefined,
      targetLanguage: body.targetLanguage?.trim() || undefined,
      apiKey: body.apiKey,
      apiBaseUrl: body.apiBaseUrl,
      modelName: body.modelName,
    };

    const hasApiKey = Boolean(payload.apiKey || process.env.OPENAI_API_KEY);

    const raw = hasApiKey
      ? await requestChatJson(payload)
      : JSON.stringify(mockTranslateNodeMap(payload.nodeMap, payload.action));

    const nodeMap = parseTranslatedNodeMap(raw, keys);

    return Response.json({ nodeMap });
  } catch (error) {
    const message = error instanceof Error ? error.message : "结构化文档处理失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
