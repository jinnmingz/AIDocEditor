"use client";

import { useState } from "react";
import { LanguagesIcon, Loader2Icon, SettingsIcon, SparklesIcon } from "lucide-react";
import { TerminologyPanel } from "@/components/sidebar/TerminologyPanel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiAction } from "@/lib/ai/types";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { cn } from "@/lib/utils";

type FunctionSidebarProps = {
  hasDocument: boolean;
  isProcessing: boolean;
  onBulkAction: (action: AiAction, additionalInstruction: string) => Promise<void>;
  onOpenSettings: () => void;
  className?: string;
};

export function FunctionSidebar({
  hasDocument,
  isProcessing,
  onBulkAction,
  onOpenSettings,
  className,
}: FunctionSidebarProps) {
  const translateAdditionalInstruction = useSettingsStore(
    (state) => state.translateAdditionalInstruction,
  );
  const polishAdditionalInstruction = useSettingsStore(
    (state) => state.polishAdditionalInstruction,
  );
  const setTranslateAdditionalInstruction = useSettingsStore(
    (state) => state.setTranslateAdditionalInstruction,
  );
  const setPolishAdditionalInstruction = useSettingsStore(
    (state) => state.setPolishAdditionalInstruction,
  );
  const apiKey = useSettingsStore((state) => state.apiKey);
  const hasApiKey = Boolean(apiKey.trim());

  const [activeAction, setActiveAction] = useState<AiAction | null>(null);

  const runAction = async (action: AiAction) => {
    const instruction =
      action === "translate" ? translateAdditionalInstruction : polishAdditionalInstruction;

    setActiveAction(action);
    try {
      await onBulkAction(action, instruction);
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <aside
      className={cn(
        "flex w-72 shrink-0 flex-col border-r border-[var(--color-border)] bg-white",
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">功能区</h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">术语库与批量处理</p>
        </div>
      </div>

      <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <section className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="translate-additional-instruction"
              className="text-xs font-medium text-[var(--color-text-secondary)]"
            >
              翻译附加指令
            </label>
            <Textarea
              id="translate-additional-instruction"
              rows={3}
              value={translateAdditionalInstruction}
              onChange={(event) => setTranslateAdditionalInstruction(event.target.value)}
              placeholder="翻译附加指令（可选，如：使用 UK Garage 相关术语）…"
              disabled={isProcessing}
            />
            <Button
              type="button"
              className="w-full gap-1.5"
              disabled={!hasDocument || isProcessing || !hasApiKey}
              onClick={() => void runAction("translate")}
            >
              {isProcessing && activeAction === "translate" ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LanguagesIcon className="h-3.5 w-3.5" />
              )}
              一键翻译
            </Button>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="polish-additional-instruction"
              className="text-xs font-medium text-[var(--color-text-secondary)]"
            >
              润色附加指令
            </label>
            <Textarea
              id="polish-additional-instruction"
              rows={3}
              value={polishAdditionalInstruction}
              onChange={(event) => setPolishAdditionalInstruction(event.target.value)}
              placeholder="润色附加指令（可选，如：语气更委婉一些）…"
              disabled={isProcessing}
            />
            <Button
              type="button"
              variant="outline"
              className="w-full gap-1.5"
              disabled={!hasDocument || isProcessing || !hasApiKey}
              onClick={() => void runAction("polish")}
            >
              {isProcessing && activeAction === "polish" ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SparklesIcon className="h-3.5 w-3.5" />
              )}
              一键润色
            </Button>
          </div>
        </section>

        {!hasApiKey ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            请先在下方「全局设置」填写您自己的 API Key，再使用翻译/润色。
          </p>
        ) : null}

        <TerminologyPanel />
      </div>

      <div className="shrink-0 border-t border-[var(--color-border-subtle)] px-4 py-3">
        <Button type="button" variant="outline" size="sm" className="w-full gap-1.5" onClick={onOpenSettings}>
          <SettingsIcon className="h-3.5 w-3.5" />
          全局设置
        </Button>
      </div>
    </aside>
  );
}
