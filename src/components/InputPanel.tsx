"use client";

import { useRef, useState } from "react";
import { FileImportIcon } from "./icons";

const IMPORT_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type InputPanelProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
};

export function InputPanel({ value, onChange, placeholder }: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const handleImportClick = () => {
    setImportError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsImporting(true);
    setImportError(null);

    try {
      const { importDocumentText } = await import("@/lib/document-import");
      const text = await importDocumentText(file);
      onChange(text);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "导入失败，请重试");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-sm"
      aria-label="输入区域"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">输入</h2>
          <p className="text-xs text-[var(--color-text-muted)]">粘贴或导入 .docx / .pdf 文档</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={handleImportClick}
            disabled={isImporting}
            title="支持 .docx 与 .pdf，导入后可在此编辑"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent-ring)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ring)] disabled:cursor-wait disabled:opacity-60"
          >
            <FileImportIcon className="h-4 w-4" />
            {isImporting ? "导入中…" : "导入文档"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={IMPORT_ACCEPT}
            onChange={handleFileChange}
            className="sr-only"
            aria-label="选择 .docx 或 .pdf 文件"
          />
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          className="scrollbar-thin h-full min-h-[240px] w-full resize-none overflow-y-auto border-0 bg-transparent px-4 py-4 text-sm leading-relaxed text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-0"
        />
        {value.length === 0 && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-background)]/60 px-3 py-2 text-xs text-[var(--color-text-muted)]">
            支持直接粘贴文本，或导入 Word / PDF 后在左侧编辑
          </div>
        )}
      </div>

      <footer className="shrink-0 space-y-1 border-t border-[var(--color-border-subtle)] px-4 py-2">
        {importError && (
          <p className="text-xs text-red-600" role="alert">
            {importError}
          </p>
        )}
        <span className="text-xs text-[var(--color-text-muted)]">
          {value.length > 0
            ? `${value.length.toLocaleString()} 字符 · ${value.split(/\n/).length.toLocaleString()} 行`
            : "等待输入"}
        </span>
      </footer>
    </section>
  );
}
