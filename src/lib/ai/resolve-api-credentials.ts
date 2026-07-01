const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4o";

function allowDevEnvFallback(): boolean {
  return process.env.NODE_ENV === "development";
}

/** 优先使用用户在本机设置里填写的 Key；生产环境不使用服务端环境变量。 */
export function resolveApiKey(clientKey?: string): string | null {
  const trimmed = clientKey?.trim();
  if (trimmed) return trimmed;

  if (allowDevEnvFallback()) {
    const envKey = process.env.OPENAI_API_KEY?.trim();
    if (envKey) return envKey;
  }

  return null;
}

export function requireApiKey(clientKey?: string): string {
  const key = resolveApiKey(clientKey);
  if (!key) {
    throw new Error("请先在设置中填写您自己的 API Key");
  }
  return key;
}

export function resolveApiBaseUrl(clientUrl?: string): string {
  const trimmed = clientUrl?.trim();
  if (trimmed) return trimmed.replace(/\/$/, "");

  if (allowDevEnvFallback()) {
    const envUrl = process.env.OPENAI_BASE_URL?.trim();
    if (envUrl) return envUrl.replace(/\/$/, "");
  }

  return DEFAULT_BASE_URL;
}

export function resolveModelName(clientModel?: string, fallback = DEFAULT_MODEL): string {
  const trimmed = clientModel?.trim();
  if (trimmed) return trimmed;

  if (allowDevEnvFallback()) {
    const envModel = process.env.OPENAI_MODEL?.trim();
    if (envModel) return envModel;
  }

  return fallback;
}
