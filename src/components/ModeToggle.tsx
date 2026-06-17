"use client";

import type { DocMode } from "@/lib/ai/types";

export type { DocMode };

type ModeToggleProps = {
  mode: DocMode;
  onChange: (mode: DocMode) => void;
};

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div
      className="inline-flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5"
      role="group"
      aria-label="文档模式切换"
    >
      <button
        type="button"
        onClick={() => onChange("design")}
        aria-pressed={mode === "design"}
        className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ring)] ${
          mode === "design"
            ? "bg-[var(--color-accent)] text-white shadow-sm"
            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
        }`}
      >
        设计文档
      </button>
      <button
        type="button"
        onClick={() => onChange("feedback")}
        aria-pressed={mode === "feedback"}
        className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ring)] ${
          mode === "feedback"
            ? "bg-[var(--color-accent)] text-white shadow-sm"
            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
        }`}
      >
        反馈文档
      </button>
    </div>
  );
}
