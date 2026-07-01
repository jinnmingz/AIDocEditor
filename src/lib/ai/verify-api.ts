export type VerifyApiPayload = {
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};

export type VerifyApiResult =
  | { ok: true; model: string; baseUrl: string; reply?: string }
  | { ok: false; error: string };

export async function verifyApiConnection(
  payload: VerifyApiPayload,
  signal?: AbortSignal,
): Promise<VerifyApiResult> {
  const response = await fetch("/api/ai/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  const data = (await response.json().catch(() => null)) as
    | { ok?: boolean; model?: string; baseUrl?: string; reply?: string; error?: string }
    | null;

  if (data?.ok) {
    return {
      ok: true,
      model: data.model ?? payload.modelName ?? "",
      baseUrl: data.baseUrl ?? payload.apiBaseUrl ?? "",
      reply: data.reply,
    };
  }

  return {
    ok: false,
    error: data?.error ?? `请求失败（HTTP ${response.status}）`,
  };
}
