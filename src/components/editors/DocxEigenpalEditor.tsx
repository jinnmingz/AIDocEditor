"use client";

import { useMemo, useRef } from "react";
import { DownloadIcon } from "lucide-react";
import { DocxEditor, type DocxEditorRef } from "@eigenpal/docx-editor-react";
import zhCN from "@eigenpal/docx-editor-i18n/zh-CN";
import { cn } from "@/lib/utils";

import "@eigenpal/docx-editor-react/styles.css";
import "./docx-eigenpal.css";

type DocxEigenpalEditorProps = {
  file: File;
  className?: string;
  /** 显式 remount 键；未传时按 file 元数据变化 remount */
  reloadKey?: string | number;
  onReady?: (editor: DocxEditorRef) => void;
  onSelectionChange?: () => void;
  onError?: (message: string) => void;
  showToolbarExport?: boolean;
  exportFileName?: string;
};

export function DocxEigenpalEditor({
  file,
  className,
  reloadKey,
  onReady,
  onSelectionChange,
  onError,
  showToolbarExport = false,
  exportFileName,
}: DocxEigenpalEditorProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<DocxEditorRef>(null);
  const onReadyRef = useRef(onReady);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onErrorRef = useRef(onError);

  onReadyRef.current = onReady;
  onSelectionChangeRef.current = onSelectionChange;
  onErrorRef.current = onError;

  const documentName = useMemo(() => file.name.replace(/\.docx$/i, ""), [file.name]);
  const editorKey =
    reloadKey !== undefined
      ? String(reloadKey)
      : `${file.name}-${file.lastModified}-${file.size}`;

  const handleExport = async () => {
    try {
      const buffer = await editorRef.current?.save();
      if (!buffer) {
        onErrorRef.current?.("导出失败：文档尚未就绪");
        return;
      }

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = exportFileName ?? `${documentName}-edited.docx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "导出 DOCX 失败";
      onErrorRef.current?.(message);
    }
  };

  return (
    <div ref={shellRef} className={cn("docx-editor-shell", className)}>
      <DocxEditor
        key={editorKey}
        ref={editorRef}
        documentBuffer={file}
        documentName={documentName}
        author="AudioDoc AI"
        mode="editing"
        showToolbar
        showZoomControl={false}
        showMarginGuides
        showRuler
        initialZoom={1}
        colorMode="light"
        i18n={zhCN}
        onError={(error) => onErrorRef.current?.(error.message)}
        onSelectionChange={() => onSelectionChangeRef.current?.()}
        onEditorViewReady={() => {
          if (editorRef.current) {
            onReadyRef.current?.(editorRef.current);
          }
        }}
        toolbarExtra={
          showToolbarExport ? (
            <button type="button" className="docx-export-btn" onClick={() => void handleExport()}>
              <DownloadIcon className="h-3.5 w-3.5" />
              导出 DOCX
            </button>
          ) : undefined
        }
      />
    </div>
  );
}

export function exportDocxEditor(editor: DocxEditorRef | null): Promise<ArrayBuffer | null> {
  return editor?.save() ?? Promise.resolve(null);
}
