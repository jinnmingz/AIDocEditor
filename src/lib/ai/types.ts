import type { TermEntry } from "@/lib/terminology/types";

export type AiAction = "translate" | "polish";

export type DocMode = "design" | "feedback";

export type AiProcessScope = "default" | "local";

export type AiProcessRequest = {
  text: string;
  action: AiAction;
  mode: DocMode;
  glossary?: TermEntry[];
  scope?: AiProcessScope;
  targetLanguage?: string;
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
};
