"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_DESIGN_MODE_PROMPT,
  DEFAULT_FEEDBACK_MODE_PROMPT,
  DEFAULT_POLISH_IRON_RULES_PROMPT,
  DEFAULT_TRANSLATE_IRON_RULES_PROMPT,
  useSettingsStore,
} from "@/stores/useSettingsStore";
import {
  DEFAULT_TARGET_LANGUAGE,
  TRANSLATION_LANGUAGE_PRESETS,
} from "@/lib/ai/translation-languages";

type SettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const store = useSettingsStore();

  const [apiKey, setApiKey] = useState(store.apiKey);
  const [apiBaseUrl, setApiBaseUrl] = useState(store.apiBaseUrl);
  const [modelName, setModelName] = useState(store.modelName);
  const [targetLanguage, setTargetLanguage] = useState(store.targetLanguage);
  const [designModePrompt, setDesignModePrompt] = useState(store.designModePrompt);
  const [feedbackModePrompt, setFeedbackModePrompt] = useState(store.feedbackModePrompt);
  const [translateIronRulesPrompt, setTranslateIronRulesPrompt] = useState(store.translateIronRulesPrompt);
  const [polishIronRulesPrompt, setPolishIronRulesPrompt] = useState(store.polishIronRulesPrompt);

  useEffect(() => {
    if (!open) return;
    setApiKey(store.apiKey);
    setApiBaseUrl(store.apiBaseUrl);
    setModelName(store.modelName);
    setTargetLanguage(store.targetLanguage);
    setDesignModePrompt(store.designModePrompt);
    setFeedbackModePrompt(store.feedbackModePrompt);
    setTranslateIronRulesPrompt(store.translateIronRulesPrompt);
    setPolishIronRulesPrompt(store.polishIronRulesPrompt);
  }, [open, store]);

  const handleSave = () => {
    store.setApiKey(apiKey.trim());
    store.setApiBaseUrl(apiBaseUrl.trim() || "https://api.openai.com/v1");
    store.setModelName(modelName.trim() || "gpt-4o");
    store.setTargetLanguage(targetLanguage.trim() || DEFAULT_TARGET_LANGUAGE);
    store.setDesignModePrompt(designModePrompt);
    store.setFeedbackModePrompt(feedbackModePrompt);
    store.setTranslateIronRulesPrompt(translateIronRulesPrompt);
    store.setPolishIronRulesPrompt(polishIronRulesPrompt);
    onOpenChange(false);
  };

  const handleReset = () => {
    store.resetSettings();
    setApiKey("");
    setApiBaseUrl("https://api.openai.com/v1");
    setModelName("gpt-4o");
    setTargetLanguage(DEFAULT_TARGET_LANGUAGE);
    setDesignModePrompt(DEFAULT_DESIGN_MODE_PROMPT);
    setFeedbackModePrompt(DEFAULT_FEEDBACK_MODE_PROMPT);
    setTranslateIronRulesPrompt(DEFAULT_TRANSLATE_IRON_RULES_PROMPT);
    setPolishIronRulesPrompt(DEFAULT_POLISH_IRON_RULES_PROMPT);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>全局设置</DialogTitle>
          <DialogDescription>
            配置 API 连接与文档模式提示词，设置将自动保存到本地浏览器。
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="api" className="w-full">
          <TabsList>
            <TabsTrigger value="api">API 配置</TabsTrigger>
            <TabsTrigger value="translation">翻译设置</TabsTrigger>
            <TabsTrigger value="modes">模式配置</TabsTrigger>
            <TabsTrigger value="actions">动作铁律</TabsTrigger>
          </TabsList>

          <TabsContent value="api" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="api-key">API Key</Label>
              <Input
                id="api-key"
                type="password"
                placeholder="sk-..."
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-base-url">Base URL</Label>
              <Input
                id="api-base-url"
                type="url"
                placeholder="https://api.openai.com/v1"
                value={apiBaseUrl}
                onChange={(event) => setApiBaseUrl(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="model-name">模型</Label>
              <Input
                id="model-name"
                type="text"
                placeholder="如 gpt-4o、deepseek-chat、claude-3-5-sonnet-20241022"
                value={modelName}
                onChange={(event) => setModelName(event.target.value)}
                autoComplete="off"
              />
              <p className="text-[10px] text-[var(--color-text-muted)]">
                支持自由填写任意模型 ID，需与 Base URL 对应服务商一致。
              </p>
            </div>
          </TabsContent>

          <TabsContent value="translation" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="target-language">局部/全局翻译目标语种</Label>
              <Input
                id="target-language"
                list="target-language-presets"
                placeholder={DEFAULT_TARGET_LANGUAGE}
                value={targetLanguage}
                onChange={(event) => setTargetLanguage(event.target.value)}
              />
              <datalist id="target-language-presets">
                {TRANSLATION_LANGUAGE_PRESETS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </datalist>
              <p className="text-[10px] text-[var(--color-text-muted)]">
                支持预设语种或自定义输入（如 Vietnamese、Italian）。浮动工具「局部翻译」会使用此设置。
              </p>
            </div>
          </TabsContent>

          <TabsContent value="modes" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="design-prompt">设计文档模式提示词</Label>
              <Textarea
                id="design-prompt"
                rows={6}
                value={designModePrompt}
                onChange={(event) => setDesignModePrompt(event.target.value)}
                placeholder={DEFAULT_DESIGN_MODE_PROMPT}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="feedback-prompt">反馈文档模式提示词</Label>
              <Textarea
                id="feedback-prompt"
                rows={6}
                value={feedbackModePrompt}
                onChange={(event) => setFeedbackModePrompt(event.target.value)}
                placeholder={DEFAULT_FEEDBACK_MODE_PROMPT}
              />
            </div>
          </TabsContent>

          <TabsContent value="actions" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="translate-iron-rules">一键翻译铁律提示词</Label>
              <Textarea
                id="translate-iron-rules"
                rows={8}
                value={translateIronRulesPrompt}
                onChange={(event) => setTranslateIronRulesPrompt(event.target.value)}
                placeholder={DEFAULT_TRANSLATE_IRON_RULES_PROMPT}
              />
              <p className="text-[10px] text-[var(--color-text-muted)]">
                控制批量翻译的任务描述、结构约束与 JSON 输出规则。侧边栏「翻译附加指令」会追加在此之上。
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="polish-iron-rules">一键润色铁律提示词</Label>
              <Textarea
                id="polish-iron-rules"
                rows={8}
                value={polishIronRulesPrompt}
                onChange={(event) => setPolishIronRulesPrompt(event.target.value)}
                placeholder={DEFAULT_POLISH_IRON_RULES_PROMPT}
              />
              <p className="text-[10px] text-[var(--color-text-muted)]">
                控制批量润色的任务描述、结构约束与 JSON 输出规则。侧边栏「润色附加指令」会追加在此之上。
              </p>
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-4">
          <Button type="button" variant="outline" size="sm" onClick={handleReset}>
            恢复默认
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="button" size="sm" onClick={handleSave}>
              保存设置
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
