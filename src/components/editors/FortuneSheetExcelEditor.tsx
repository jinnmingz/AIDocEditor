"use client";

import { useEffect, useRef, useState } from "react";
import { Workbook, type WorkbookInstance } from "@fortune-sheet/react";
import type { Sheet } from "@fortune-sheet/core";
import { parseXlsxToFortuneSheets } from "@/lib/fortune-sheet/xlsx-to-fortune";
import { cn } from "@/lib/utils";

import "@fortune-sheet/react/dist/index.css";
import "./fortune-sheet.css";

const DEFAULT_SHEET: Sheet[] = [{ name: "Sheet1" }];

type FortuneSheetExcelEditorProps = {
  file: File | null;
  className?: string;
  onReady?: (api: WorkbookInstance) => void;
  onError?: (message: string) => void;
  onSheetsChange?: (sheets: Sheet[]) => void;
};

export function FortuneSheetExcelEditor({
  file,
  className,
  onReady,
  onError,
  onSheetsChange,
}: FortuneSheetExcelEditorProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const workbookRef = useRef<WorkbookInstance>(null);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onSheetsChangeRef = useRef(onSheetsChange);

  const [sheets, setSheets] = useState<Sheet[]>(DEFAULT_SHEET);
  const [workbookKey, setWorkbookKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onSheetsChangeRef.current = onSheetsChange;
  }, [onReady, onError, onSheetsChange]);

  const handleSheetsChange = (nextSheets: Sheet[]) => {
    setSheets(nextSheets);
    onSheetsChangeRef.current?.(nextSheets);
  };

  useEffect(() => {
    if (!file) {
      setSheets(DEFAULT_SHEET);
      setWorkbookKey((key) => key + 1);
      return;
    }

    const currentFile = file;
    let cancelled = false;

    async function loadWorkbook() {
      setIsLoading(true);

      try {
        const result = await parseXlsxToFortuneSheets(currentFile);
        if (cancelled) return;

        setSheets(result.sheets);
        setWorkbookKey((key) => key + 1);
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : "Excel 文件加载失败";
          onErrorRef.current?.(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadWorkbook();

    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => {
    if (!isLoading && workbookRef.current) {
      onReadyRef.current?.(workbookRef.current);
    }
  }, [isLoading, workbookKey]);

  return (
    <div ref={shellRef} className={cn("fortune-sheet-shell relative h-full min-h-0 w-full", className)}>
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-4 py-2 text-sm text-[var(--color-text-secondary)] shadow-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)]" />
            正在加载表格…
          </div>
        </div>
      )}

      <Workbook
        key={workbookKey}
        ref={workbookRef}
        data={sheets}
        onChange={handleSheetsChange}
        lang="zh"
        showToolbar
        showFormulaBar
        showSheetTabs
      />
    </div>
  );
}
