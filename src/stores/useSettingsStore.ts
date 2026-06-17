import { create } from "zustand";
import { persist } from "zustand/middleware";

import { DEFAULT_TARGET_LANGUAGE } from "@/lib/ai/translation-languages";

export const DEFAULT_DESIGN_MODE_PROMPT =
  "你是一个专业的游戏音频设计师，正在处理音乐设计文档。注意文档中提供的音视频材料仅作为 References（参考），绝不是可以直接进引擎的 Assets（资产）。在进行语言处理时：don't change the structure, don't summarize, translate directly。";

export const DEFAULT_FEEDBACK_MODE_PROMPT =
  "你是一位资深的音频导演，正在处理给外部作曲家的修改反馈。语气需要专业且具建设性。核心铁律：don't help me fuse and summarize, polish on the structure of my document。";

export const DEFAULT_TRANSLATE_IRON_RULES_PROMPT = [
  "任务：对整篇文档执行直接翻译，保持原有结构与段落顺序，不要总结或合并内容。",
  "Translate each text value directly.",
  "don't change the structure, don't summarize, translate directly.",
  "You MUST return ONLY a valid JSON object.",
  "Keep ALL keys exactly identical to the input — do not add, remove, rename, or reorder keys.",
  "Only modify the string VALUES (translate the text).",
  "Do not wrap the JSON in markdown code fences.",
  "Do not include explanations or comments.",
].join("\n");

export const DEFAULT_POLISH_IRON_RULES_PROMPT = [
  "任务：对整篇文档执行专业润色，保持原有结构与段落顺序，不要总结或合并内容。",
  "Polish each text value for clarity and professionalism.",
  "don't help me fuse and summarize, polish on the structure of my document.",
  "You MUST return ONLY a valid JSON object.",
  "Keep ALL keys exactly identical to the input — do not add, remove, rename, or reorder keys.",
  "Only modify the string VALUES (polish the text).",
  "Do not wrap the JSON in markdown code fences.",
  "Do not include explanations or comments.",
].join("\n");

export type SettingsState = {
  apiKey: string;
  apiBaseUrl: string;
  modelName: string;
  targetLanguage: string;
  designModePrompt: string;
  feedbackModePrompt: string;
  translateAdditionalInstruction: string;
  polishAdditionalInstruction: string;
  translateIronRulesPrompt: string;
  polishIronRulesPrompt: string;
};

type SettingsActions = {
  setApiKey: (apiKey: string) => void;
  setApiBaseUrl: (apiBaseUrl: string) => void;
  setModelName: (modelName: string) => void;
  setTargetLanguage: (targetLanguage: string) => void;
  setDesignModePrompt: (prompt: string) => void;
  setFeedbackModePrompt: (prompt: string) => void;
  setTranslateAdditionalInstruction: (instruction: string) => void;
  setPolishAdditionalInstruction: (instruction: string) => void;
  setTranslateIronRulesPrompt: (prompt: string) => void;
  setPolishIronRulesPrompt: (prompt: string) => void;
  resetSettings: () => void;
};

export type SettingsStore = SettingsState & SettingsActions;

const DEFAULT_SETTINGS: SettingsState = {
  apiKey: "",
  apiBaseUrl: "https://api.openai.com/v1",
  modelName: "gpt-4o",
  targetLanguage: DEFAULT_TARGET_LANGUAGE,
  designModePrompt: DEFAULT_DESIGN_MODE_PROMPT,
  feedbackModePrompt: DEFAULT_FEEDBACK_MODE_PROMPT,
  translateAdditionalInstruction: "",
  polishAdditionalInstruction: "",
  translateIronRulesPrompt: DEFAULT_TRANSLATE_IRON_RULES_PROMPT,
  polishIronRulesPrompt: DEFAULT_POLISH_IRON_RULES_PROMPT,
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setApiKey: (apiKey) => set({ apiKey }),
      setApiBaseUrl: (apiBaseUrl) => set({ apiBaseUrl }),
      setModelName: (modelName) => set({ modelName }),
      setTargetLanguage: (targetLanguage) => set({ targetLanguage }),
      setDesignModePrompt: (designModePrompt) => set({ designModePrompt }),
      setFeedbackModePrompt: (feedbackModePrompt) => set({ feedbackModePrompt }),
      setTranslateAdditionalInstruction: (translateAdditionalInstruction) =>
        set({ translateAdditionalInstruction }),
      setPolishAdditionalInstruction: (polishAdditionalInstruction) =>
        set({ polishAdditionalInstruction }),
      setTranslateIronRulesPrompt: (translateIronRulesPrompt) => set({ translateIronRulesPrompt }),
      setPolishIronRulesPrompt: (polishIronRulesPrompt) => set({ polishIronRulesPrompt }),
      resetSettings: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: "audiodoc-settings",
      partialize: (state) => ({
        apiKey: state.apiKey,
        apiBaseUrl: state.apiBaseUrl,
        modelName: state.modelName,
        targetLanguage: state.targetLanguage,
        designModePrompt: state.designModePrompt,
        feedbackModePrompt: state.feedbackModePrompt,
        translateAdditionalInstruction: state.translateAdditionalInstruction,
        polishAdditionalInstruction: state.polishAdditionalInstruction,
        translateIronRulesPrompt: state.translateIronRulesPrompt,
        polishIronRulesPrompt: state.polishIronRulesPrompt,
      }),
    },
  ),
);
