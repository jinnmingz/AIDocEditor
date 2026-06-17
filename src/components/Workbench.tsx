"use client";

import { useRef, useState } from "react";
import { SettingsIcon } from "lucide-react";
import { AudioWaveIcon } from "./icons";
import { ModeToggle, type DocMode } from "./ModeToggle";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { FunctionSidebar } from "@/components/sidebar/FunctionSidebar";
import {
  TripleColumnWorkspace,
  type TripleColumnWorkspaceHandle,
} from "@/components/workspace/TripleColumnWorkspace";
import { Button } from "@/components/ui/button";
import type { AiAction } from "@/lib/ai/types";
import type { TermEntry } from "@/lib/terminology/types";

const MODE_CONFIG: Record<DocMode, { label: string }> = {
  design: { label: "设计文档模式" },
  feedback: { label: "反馈文档模式" },
};

const DEFAULT_TERMS: TermEntry[] = [
  { id: "term-wuxia", source: "Wuxia", target: "武侠" },
];

export function Workbench() {
  const workspaceRef = useRef<TripleColumnWorkspaceHandle>(null);

  const [mode, setMode] = useState<DocMode>("design");
  const [terms, setTerms] = useState<TermEntry[]>(DEFAULT_TERMS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasDocument, setHasDocument] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const config = MODE_CONFIG[mode];

  const handleBulkAction = async (action: AiAction, additionalInstruction: string) => {
    await workspaceRef.current?.runBulkAction(action, additionalInstruction);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--color-background)]">
      <header className="h-14 shrink-0 border-b border-[var(--color-border)] bg-white">
        <div className="flex h-full items-center justify-between gap-4 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-accent)] text-white">
              <AudioWaveIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-[var(--color-text-primary)]">
                AudioDoc AI
              </h1>
              <p className="hidden truncate text-xs text-[var(--color-text-muted)] sm:block">
                游戏音频文档润色与翻译
              </p>
            </div>
            <span className="ml-1 hidden items-center gap-1.5 rounded-full bg-[var(--color-accent-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent)] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
              {config.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              aria-label="打开全局设置"
            >
              <SettingsIcon className="h-4 w-4" />
            </Button>
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
        </div>
      </header>

      <div className="relative flex h-[calc(100vh-3.5rem)] min-h-0">
        <FunctionSidebar
          terms={terms}
          onTermsChange={setTerms}
          hasDocument={hasDocument}
          isProcessing={isProcessing}
          onBulkAction={handleBulkAction}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <TripleColumnWorkspace
          ref={workspaceRef}
          mode={mode}
          terms={terms}
          onProcessingChange={setIsProcessing}
          onDocumentChange={setHasDocument}
        />
      </div>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
