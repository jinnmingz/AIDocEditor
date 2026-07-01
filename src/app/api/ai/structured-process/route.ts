import { requestChatCompletionText } from "@/lib/ai/chat-completion";
import {
  requireApiKey,
  resolveApiBaseUrl,
  resolveModelName,
} from "@/lib/ai/resolve-api-credentials";
import { chunkNodeMap } from "@/lib/ai/structured-chunking";
import type { StructuredProcessRequest } from "@/lib/ai/structured-process";
import { buildStructuredUserPrompt } from "@/lib/ai/structured-prompt";
import { parseTranslatedNodeMap, type TextNodeMap } from "@/lib/editor/text-node-map";

export const runtime = "nodejs";
export const maxDuration = 60;

async function requestChunkNodeMap(
  request: StructuredProcessRequest,
  nodeMap: TextNodeMap,
  apiKey: string,
  baseUrl: string,
  model: string,
): Promise<TextNodeMap> {
  const raw = await requestChatCompletionText({
    apiKey,
    baseUrl,
    model,
    temperature: 0.1,
    preferJsonObject: true,
    messages: [
      { role: "system", content: request.systemPrompt },
      {
        role: "user",
        content: buildStructuredUserPrompt(nodeMap, request.action, request.targetLanguage),
      },
    ],
  });

  return parseTranslatedNodeMap(raw, Object.keys(nodeMap));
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

    const apiKey = requireApiKey(payload.apiKey);
    const baseUrl = resolveApiBaseUrl(payload.apiBaseUrl);
    const model = resolveModelName(payload.modelName);

    const chunks = chunkNodeMap(payload.nodeMap);
    const merged: TextNodeMap = {};

    for (let index = 0; index < chunks.length; index += 1) {
      const chunk = chunks[index];
      try {
        const part = await requestChunkNodeMap(payload, chunk, apiKey, baseUrl, model);
        Object.assign(merged, part);
      } catch (error) {
        const detail = error instanceof Error ? error.message : "分块处理失败";
        const batchLabel = chunks.length > 1 ? `（第 ${index + 1}/${chunks.length} 批）` : "";
        throw new Error(`${detail}${batchLabel}`);
      }
    }

    return Response.json({ nodeMap: merged });
  } catch (error) {
    const message = error instanceof Error ? error.message : "结构化文档处理失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
