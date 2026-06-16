"use client";

import { useEffect, useRef, useState } from "react";
import { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import UniverPresetSheetsCoreZhCN from "@univerjs/preset-sheets-core/locales/zh-CN";
import { createUniver, LocaleType, mergeLocales, type IWorkbookData } from "@univerjs/presets";
import type { FUniver } from "@univerjs/core/facade";
import { parseXlsxToWorkbookData } from "@/lib/univer/xlsx-to-univer";
import { cn } from "@/lib/utils";

import "@univerjs/preset-sheets-core/lib/index.css";

type UniverExcelEditorProps = {
  file: File | null;
  className?: string;
  onReady?: (api: FUniver) => void;
  onError?: (message: string) => void;
};

export function UniverExcelEditor({ file, className, onReady, onError }: UniverExcelEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const univerApiRef = useRef<FUniver | null>(null);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onReady, onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { univerAPI } = createUniver({
      locale: LocaleType.ZH_CN,
      locales: {
        [LocaleType.ZH_CN]: mergeLocales(UniverPresetSheetsCoreZhCN),
      },
      presets: [
        UniverSheetsCorePreset({
          container,
        }),
      ],
    });

    univerApiRef.current = univerAPI;
    onReadyRef.current?.(univerAPI);

    return () => {
      univerAPI.dispose();
      univerApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    const univerAPI = univerApiRef.current;
    if (!univerAPI || !file) return;

    const currentFile = file;
    let cancelled = false;

    async function loadWorkbook() {
      setIsLoading(true);

      try {
        const workbookData: IWorkbookData = await parseXlsxToWorkbookData(currentFile);
        if (cancelled || !univerApiRef.current) return;

        const api = univerApiRef.current;
        const activeWorkbook = api.getActiveWorkbook();
        if (activeWorkbook) {
          api.disposeUnit(activeWorkbook.getId());
        }

        api.createWorkbook(workbookData);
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

  return (
    <div className={cn("relative h-full min-h-0 w-full", className)}>
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-4 py-2 text-sm text-[var(--color-text-secondary)] shadow-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)]" />
            正在加载表格…
          </div>
        </div>
      )}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
