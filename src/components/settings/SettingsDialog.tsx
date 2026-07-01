"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2Icon, Loader2Icon, XCircleIcon } from "lucide-react";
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
import { verifyApiConnection } from "@/lib/ai/verify-api";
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
import { cn } from "@/lib/utils";

type ApiTestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "success"; model: string; baseUrl: string }
  | { status: "error"; message: string };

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
  const [apiTestState, setApiTestState] = useState<ApiTestState>({ status: "idle" });
  const apiTestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setApiTestState({ status: "idle" });
    setApiKey(store.apiKey);
    setApiBaseUrl(store.apiBaseUrl);
    setModelName(store.modelName);
    setTargetLanguage(store.targetLanguage);
    setDesignModePrompt(store.designModePrompt);
    setFeedbackModePrompt(store.feedbackModePrompt);
    setTranslateIronRulesPrompt(store.translateIronRulesPrompt);
    setPolishIronRulesPrompt(store.polishIronRulesPrompt);
  }, [open, store]);

  useEffect(() => {
    return () => {
      apiTestAbortRef.current?.abort();
    };
  }, []);

  const handleApiTest = async () => {
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setApiTestState({ status: "error", message: "请先填写 API Key" });
      return;
    }

    apiTestAbortRef.current?.abort();
    const controller = new AbortController();
    apiTestAbortRef.current = controller;
    setApiTestState({ status: "testing" });

    const result = await verifyApiConnection(
      {
        apiKey: trimmedKey,
        apiBaseUrl: apiBaseUrl.trim() || undefined,
        modelName: modelName.trim() || undefined,
      },
      controller.signal,
    );

    if (controller.signal.aborted) return;

    if (result.ok) {
      setApiTestState({
        status: "success",
        model: result.model,
        baseUrl: result.baseUrl,
      });
      return;
    }

    setApiTestState({ status: "error", message: result.error });
  };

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
            API Key 由每人自行填写，仅保存在本机浏览器，翻译/润色时随请求发送，不会在服务器上统一代付。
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
                onChange={(event) => {
                  setApiKey(event.target.value);
                  setApiTestState({ status: "idle" });
                }}
                autoComplete="off"
              />
              <p className="text-xs text-[var(--color-text-muted)]">
                每人使用自己的 Key，费用各自承担，不会走部署者的账户。
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="api-base-url">Base URL</Label>
              <Input
                id="api-base-url"
                type="url"
                placeholder="https://api.openai.com/v1"
                value={apiBaseUrl}
                onChange={(event) => {
                  setApiBaseUrl(event.target.value);
                  setApiTestState({ status: "idle" });
                }}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="model-name">模型</Label>
              <Input
                id="model-name"
                type="text"
                placeholder="如 gpt-4o、deepseek-chat、claude-3-5-sonnet-20241022"
                value={modelName}
                onChange={(event) => {
                  setModelName(event.target.value);
                  setApiTestState({ status: "idle" });
                }}
                autoComplete="off"
              />
              <p className="text-[10px] text-[var(--color-text-muted)]">
                支持自由填写任意模型 ID，需与 Base URL 对应服务商一致。智谱示例：Base URL
                填 <code className="text-[10px]">https://open.bigmodel.cn/api/paas/v4</code>，模型填{" "}
                <code className="text-[10px]">glm-4-flash</code>。
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted,#f8fafc)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[var(--color-text-secondary)]">连接测试</p>
                  <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                    发送一条最小请求，验证 Key、Base URL 与模型是否可用（会产生极少 token 费用）。
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApiTest}
                  disabled={apiTestState.status === "testing"}
                >
                  {apiTestState.status === "testing" ? (
                    <>
                      <Loader2Icon className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      测试中…
                    </>
                  ) : (
                    "测试 API 连接"
                  )}
                </Button>
              </div>

              {apiTestState.status === "success" ? (
                <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2Icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-medium">连接成功</p>
                    <p className="mt-0.5 break-all text-[11px] opacity-90">
                      模型：{apiTestState.model}
                      <br />
                      地址：{apiTestState.baseUrl}
                    </p>
                  </div>
                </div>
              ) : null}

              {apiTestState.status === "error" ? (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <XCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium">连接失败</p>
                    <p className={cn("mt-0.5 break-all text-[11px] opacity-90")}>
                      {apiTestState.message}
                    </p>
                  </div>
                </div>
              ) : null}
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
