"use client";

import { useState } from "react";
import { LanguagesIcon, Loader2Icon, SettingsIcon, SparklesIcon } from "lucide-react";
import { TerminologyPanel } from "@/components/sidebar/TerminologyPanel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiAction } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";
import { cn } from "@/lib/utils";

type FunctionSidebarProps = {
  terms: TermEntry[];
  onTermsChange: (terms: TermEntry[]) => void;
  hasDocument: boolean;
  isProcessing: boolean;
  onBulkAction: (action: AiAction, additionalInstruction: string) => Promise<void>;
  onOpenSettings: () => void;
  className?: string;
};

export function FunctionSidebar({
  terms,
  onTermsChange,
  hasDocument,
  isProcessing,
  onBulkAction,
  onOpenSettings,
  className,
}: FunctionSidebarProps) {
  const [additionalInstruction, setAdditionalInstruction] = useState("");
  const [activeAction, setActiveAction] = useState<AiAction | null>(null);

  const runAction = async (action: AiAction) => {
    setActiveAction(action);
    try {
      await onBulkAction(action, additionalInstruction);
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
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">功能区</h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">术语库与批量处理</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenSettings}
          aria-label="打开设置"
        >
          <SettingsIcon className="h-4 w-4" />
        </Button>
      </div>

      <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <section className="space-y-2">
          <label htmlFor="additional-instruction" className="text-xs font-medium text-[var(--color-text-secondary)]">
            附加指令
          </label>
          <Textarea
            id="additional-instruction"
            rows={4}
            value={additionalInstruction}
            onChange={(event) => setAdditionalInstruction(event.target.value)}
            placeholder="附加指令 (可选，如：语气更委婉一些、使用 UK Garage 相关术语)..."
            disabled={isProcessing}
          />
        </section>

        <section className="grid grid-cols-1 gap-2">
          <Button
            type="button"
            className="w-full gap-1.5"
            disabled={!hasDocument || isProcessing}
            onClick={() => void runAction("translate")}
          >
            {isProcessing && activeAction === "translate" ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LanguagesIcon className="h-3.5 w-3.5" />
            )}
            一键翻译
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full gap-1.5"
            disabled={!hasDocument || isProcessing}
            onClick={() => void runAction("polish")}
          >
            {isProcessing && activeAction === "polish" ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SparklesIcon className="h-3.5 w-3.5" />
            )}
            一键润色
          </Button>
        </section>

        <TerminologyPanel terms={terms} onChange={onTermsChange} />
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
