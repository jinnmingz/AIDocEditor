"use client";

import { useState } from "react";
import { AudioWaveIcon } from "./icons";
import { DocumentWorkspace } from "./DocumentWorkspace";
import { ModeToggle, type DocMode } from "./ModeToggle";

const MODE_CONFIG: Record<DocMode, { label: string }> = {
  design: { label: "设计文档模式" },
  feedback: { label: "反馈文档模式" },
};

export function Workbench() {
  const [mode, setMode] = useState<DocMode>("design");
  const config = MODE_CONFIG[mode];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--color-background)]">
      <header className="shrink-0 border-b border-[var(--color-border)] bg-white">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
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
          </div>

          <ModeToggle mode={mode} onChange={setMode} />
        </div>
      </header>

      <div className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-background)]">
        <div className="mx-auto max-w-[1600px] px-4 py-2 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-accent-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true" />
            {config.label}
          </span>
        </div>
      </div>

      <main className="mx-auto min-h-0 w-full max-w-[1600px] flex-1 p-4 sm:p-6">
        <div className="h-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
          <DocumentWorkspace />
        </div>
      </main>
    </div>
  );
}
