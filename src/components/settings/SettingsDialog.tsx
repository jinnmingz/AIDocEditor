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
  useSettingsStore,
} from "@/stores/useSettingsStore";

type SettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const store = useSettingsStore();

  const [apiKey, setApiKey] = useState(store.apiKey);
  const [apiBaseUrl, setApiBaseUrl] = useState(store.apiBaseUrl);
  const [modelName, setModelName] = useState(store.modelName);
  const [designModePrompt, setDesignModePrompt] = useState(store.designModePrompt);
  const [feedbackModePrompt, setFeedbackModePrompt] = useState(store.feedbackModePrompt);

  useEffect(() => {
    if (!open) return;
    setApiKey(store.apiKey);
    setApiBaseUrl(store.apiBaseUrl);
    setModelName(store.modelName);
    setDesignModePrompt(store.designModePrompt);
    setFeedbackModePrompt(store.feedbackModePrompt);
  }, [open, store]);

  const handleSave = () => {
    store.setApiKey(apiKey.trim());
    store.setApiBaseUrl(apiBaseUrl.trim() || "https://api.openai.com/v1");
    store.setModelName(modelName.trim() || "gpt-4o");
    store.setDesignModePrompt(designModePrompt);
    store.setFeedbackModePrompt(feedbackModePrompt);
    onOpenChange(false);
  };

  const handleReset = () => {
    store.resetSettings();
    setApiKey("");
    setApiBaseUrl("https://api.openai.com/v1");
    setModelName("gpt-4o");
    setDesignModePrompt(DEFAULT_DESIGN_MODE_PROMPT);
    setFeedbackModePrompt(DEFAULT_FEEDBACK_MODE_PROMPT);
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
            <TabsTrigger value="modes">模式配置</TabsTrigger>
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
