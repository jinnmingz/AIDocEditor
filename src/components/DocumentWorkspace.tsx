"use client";

import { useRef, useState } from "react";
import { FileSpreadsheetIcon, FileTextIcon, UploadIcon } from "lucide-react";
import { FortuneSheetExcelEditor } from "@/components/editors/FortuneSheetExcelEditor";
import { DocxEigenpalEditorLazy } from "@/components/editors/DocxEigenpalEditorLazy";
import { cn } from "@/lib/utils";

type DocumentKind = "docx" | "xlsx" | null;

function detectDocumentKind(file: File): DocumentKind {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".xlsx")) return "xlsx";
  return null;
}

const ACCEPT_TYPES =
  ".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function DocumentWorkspace() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [documentKind, setDocumentKind] = useState<DocumentKind>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUploadClick = () => {
    setError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const kind = detectDocumentKind(file);
    if (!kind) {
      setError("请上传 .docx 或 .xlsx 文件");
      return;
    }

    setUploadedFile(file);
    setDocumentKind(kind);
    setFileName(file.name);
    setError(null);
  };

  const subtitle =
    fileName ??
    "支持 .docx 与 .xlsx，在网页中直接预览与编辑（开源引擎，无商业授权）";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">文档工作区</h2>
          <p className="truncate text-xs text-[var(--color-text-muted)]">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleUploadClick}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-accent-ring)] hover:text-[var(--color-text-primary)]"
        >
          <UploadIcon className="h-3.5 w-3.5" />
          {uploadedFile ? "重新上传" : "上传文档"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_TYPES}
          onChange={handleFileChange}
          className="sr-only"
          aria-label="选择 Word 或 Excel 文件"
        />
      </header>

      <div className="relative min-h-0 flex-1 bg-[var(--color-background)] p-4">
        {uploadedFile && documentKind === "xlsx" ? (
          <div className="h-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
            <FortuneSheetExcelEditor file={uploadedFile} className="h-full" onError={setError} />
          </div>
        ) : uploadedFile && documentKind === "docx" ? (
          <div className="h-full overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
            <DocxEigenpalEditorLazy file={uploadedFile} className="h-full" onError={setError} />
          </div>
        ) : (
          <button
            type="button"
            onClick={handleUploadClick}
            className={cn(
              "flex h-full w-full flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[var(--color-border)] bg-white transition-colors hover:border-[var(--color-accent-ring)] hover:bg-[var(--color-accent-subtle)]/30",
            )}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-accent)]">
                <FileTextIcon className="h-6 w-6" />
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-accent)]">
                <FileSpreadsheetIcon className="h-6 w-6" />
              </div>
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">上传 .docx 或 .xlsx 开始编辑</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Word 由 Eigenpal OOXML 引擎驱动；Excel 由 FortuneSheet + LuckyExcel 驱动
              </p>
            </div>
          </button>
        )}
      </div>

      {error && (
        <footer className="shrink-0 border-t border-[var(--color-border-subtle)] px-4 py-2">
          <p className="text-xs text-red-600" role="alert">
            {error}
          </p>
        </footer>
      )}
    </div>
  );
}
