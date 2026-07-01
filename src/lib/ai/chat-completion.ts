type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type RequestChatCompletionOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  preferJsonObject?: boolean;
};

function parseApiError(detail: string): string {
  const trimmed = detail.trim();
  if (!trimmed) return "模型请求失败";

  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: string; code?: string | number };
      message?: string;
    };
    return (
      parsed.error?.message ??
      parsed.message ??
      (parsed.error?.code ? `错误码 ${parsed.error.code}` : trimmed)
    );
  } catch {
    return trimmed.length > 500 ? `${trimmed.slice(0, 500)}…` : trimmed;
  }
}

export async function requestChatCompletionText(
  options: RequestChatCompletionOptions,
): Promise<string> {
  const { apiKey, baseUrl, model, messages, temperature = 0.1, preferJsonObject = true } = options;

  const buildBody = (withJsonMode: boolean) => {
    const body: Record<string, unknown> = { model, temperature, messages };
    if (withJsonMode) {
      body.response_format = { type: "json_object" };
    }
    return body;
  };

  let response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(buildBody(preferJsonObject)),
  });

  if (!response.ok && preferJsonObject) {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildBody(false)),
    });
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(parseApiError(detail));
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("模型返回内容为空");
  }

  return content;
}
