"use client";

import { useState } from "react";
import { SparkIcon } from "./icons";

type LocalEditPanelProps = {
  disabled?: boolean;
};

export function LocalEditPanel({ disabled = true }: LocalEditPanelProps) {
  const [instruction, setInstruction] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div
      className={`absolute inset-x-0 bottom-0 z-10 transition-transform duration-300 ease-out ${
        isExpanded ? "translate-y-0" : "translate-y-[calc(100%-2.75rem)]"
      }`}
    >
      <div className="mx-3 mb-3 overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-lg shadow-black/8 ring-1 ring-black/5">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--color-background)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent-ring)]"
          aria-expanded={isExpanded}
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex rounded-md bg-[var(--color-accent-subtle)] p-1">
              <SparkIcon className="h-3.5 w-3.5 text-[var(--color-accent)]" />
            </span>
            <span className="text-sm font-medium text-[var(--color-text-primary)]">局部修改</span>
            <span className="rounded-full bg-[var(--color-background)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              微端
            </span>
          </div>
          <span className="text-xs text-[var(--color-text-muted)]">
            {isExpanded ? "收起" : "展开"}
          </span>
        </button>

        <div className="border-t border-[var(--color-border-subtle)] px-4 pb-4 pt-3">
          <p className="mb-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            选中输出区域中的段落，在此描述修改意图。系统将仅对选中片段重新润色或翻译。
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              disabled={disabled}
              placeholder="例如：将这段语气改得更正式 / 保留术语但简化句式"
              className="min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-ring)] disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="button"
              disabled={disabled || instruction.trim().length === 0}
              className="shrink-0 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ring)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              应用修改
            </button>
          </div>

          <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
            {disabled ? "生成输出后可启用局部修改" : "已选中 0 个片段"}
          </p>
        </div>
      </div>
    </div>
  );
}
