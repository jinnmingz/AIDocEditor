import { create } from "zustand";
import { persist } from "zustand/middleware";

export const DEFAULT_DESIGN_MODE_PROMPT =
  "你是一个专业的游戏音频设计师，正在处理音乐设计文档。注意文档中提供的音视频材料仅作为 References（参考），绝不是可以直接进引擎的 Assets（资产）。在进行语言处理时：don't change the structure, don't summarize, translate directly。";

export const DEFAULT_FEEDBACK_MODE_PROMPT =
  "你是一位资深的音频导演，正在处理给外部作曲家的修改反馈。语气需要专业且具建设性。核心铁律：don't help me fuse and summarize, polish on the structure of my document。";

export type SettingsState = {
  apiKey: string;
  apiBaseUrl: string;
  modelName: string;
  designModePrompt: string;
  feedbackModePrompt: string;
};

type SettingsActions = {
  setApiKey: (apiKey: string) => void;
  setApiBaseUrl: (apiBaseUrl: string) => void;
  setModelName: (modelName: string) => void;
  setDesignModePrompt: (prompt: string) => void;
  setFeedbackModePrompt: (prompt: string) => void;
  resetSettings: () => void;
};

export type SettingsStore = SettingsState & SettingsActions;

const DEFAULT_SETTINGS: SettingsState = {
  apiKey: "",
  apiBaseUrl: "https://api.openai.com/v1",
  modelName: "gpt-4o",
  designModePrompt: DEFAULT_DESIGN_MODE_PROMPT,
  feedbackModePrompt: DEFAULT_FEEDBACK_MODE_PROMPT,
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setApiKey: (apiKey) => set({ apiKey }),
      setApiBaseUrl: (apiBaseUrl) => set({ apiBaseUrl }),
      setModelName: (modelName) => set({ modelName }),
      setDesignModePrompt: (designModePrompt) => set({ designModePrompt }),
      setFeedbackModePrompt: (feedbackModePrompt) => set({ feedbackModePrompt }),
      resetSettings: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: "audiodoc-settings",
      partialize: (state) => ({
        apiKey: state.apiKey,
        apiBaseUrl: state.apiBaseUrl,
        modelName: state.modelName,
        designModePrompt: state.designModePrompt,
        feedbackModePrompt: state.feedbackModePrompt,
      }),
    },
  ),
);
