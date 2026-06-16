"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CKEditor } from "@ckeditor/ckeditor5-react";
import type { DecoupledEditor as DecoupledEditorType } from "ckeditor5";
import { convertDocxToHtml } from "@/lib/ckeditor/docx-to-html";
import { createWordEditorConfig, DecoupledEditor } from "@/lib/ckeditor/word-editor-config";
import { cn } from "@/lib/utils";

import "ckeditor5/ckeditor5.css";
import "./ckeditor-word.css";

const EMPTY_DOCUMENT_HTML = "<p></p>";

type CkeditorWordEditorProps = {
  file: File | null;
  className?: string;
  onError?: (message: string) => void;
  onImportWarnings?: (warnings: string[]) => void;
};

export function CkeditorWordEditor({
  file,
  className,
  onError,
  onImportWarnings,
}: CkeditorWordEditorProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<DecoupledEditorType | null>(null);
  const onErrorRef = useRef(onError);
  const onImportWarningsRef = useRef(onImportWarnings);

  const [htmlContent, setHtmlContent] = useState(EMPTY_DOCUMENT_HTML);
  const [isLoading, setIsLoading] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  useEffect(() => {
    onErrorRef.current = onError;
    onImportWarningsRef.current = onImportWarnings;
  }, [onError, onImportWarnings]);

  useEffect(() => {
    if (!file) {
      setHtmlContent(EMPTY_DOCUMENT_HTML);
      setEditorKey((key) => key + 1);
      return;
    }

    const currentFile = file;
    let cancelled = false;

    async function importDocx() {
      setIsLoading(true);

      try {
        const result = await convertDocxToHtml(currentFile);
        if (cancelled) return;

        setHtmlContent(result.html);
        setEditorKey((key) => key + 1);
        onImportWarningsRef.current?.(result.warnings);
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : "Word 文档加载失败";
          onErrorRef.current?.(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void importDocx();

    return () => {
      cancelled = true;
    };
  }, [file]);

  const editorConfig = useMemo(() => createWordEditorConfig(htmlContent), [htmlContent]);

  const mountEditorChrome = (editor: DecoupledEditorType) => {
    editorRef.current = editor;

    const toolbarElement = editor.ui.view.toolbar.element;
    const editableElement = editor.ui.getEditableElement();

    if (toolbarRef.current && toolbarElement) {
      toolbarRef.current.innerHTML = "";
      toolbarRef.current.appendChild(toolbarElement);
    }

    if (pageRef.current && editableElement) {
      pageRef.current.innerHTML = "";
      pageRef.current.appendChild(editableElement);
    }
  };

  return (
    <div className={cn("ckeditor-word-shell relative", className)}>
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-4 py-2 text-sm text-[var(--color-text-secondary)] shadow-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)]" />
            正在解析 Word 文档…
          </div>
        </div>
      )}

      <div ref={toolbarRef} className="ckeditor-word-toolbar" />

      <div className="ckeditor-word-canvas scrollbar-thin">
        <div ref={pageRef} className="ckeditor-word-page" />
      </div>

      <CKEditor
        key={editorKey}
        editor={DecoupledEditor}
        config={editorConfig}
        data={htmlContent}
        onReady={(editor) => {
          mountEditorChrome(editor);
        }}
        onAfterDestroy={() => {
          editorRef.current = null;
        }}
      />
    </div>
  );
}
