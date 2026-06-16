"use client";

import { FileExportIcon } from "./icons";

type OutputPanelProps = {
  content: string;
  isEmpty: boolean;
  emptyHint: string;
};

export function OutputPanel({ content, isEmpty, emptyHint }: OutputPanelProps) {
  return (
    <section
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-sm"
      aria-label="输出区域"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">输出</h2>
          <p className="text-xs text-[var(--color-text-muted)]">润色与翻译结果预览</p>
        </div>
        <button
          type="button"
          disabled={isEmpty}
          title={isEmpty ? "请先生成内容" : "即将支持"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent-ring)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ring)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileExportIcon className="h-4 w-4" />
          导出 PDF
        </button>
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {isEmpty ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center">
            <div className="rounded-full bg-[var(--color-accent-subtle)] p-3">
              <FileExportIcon className="h-5 w-5 text-[var(--color-accent)]" />
            </div>
            <p className="text-sm text-[var(--color-text-secondary)]">{emptyHint}</p>
          </div>
        ) : (
          <pre className="whitespace-pre-wrap font-[family-name:var(--font-mono)] text-sm leading-relaxed text-[var(--color-text-primary)]">
            {content}
          </pre>
        )}
      </div>
    </section>
  );
}
