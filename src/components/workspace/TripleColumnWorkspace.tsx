"use client";

import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import type { Sheet } from "@fortune-sheet/core";
import {
  FileSpreadsheetIcon,
  FileTextIcon,
  Replace,
  UploadIcon,
} from "lucide-react";
import { FloatingAiMenu } from "@/components/ai/FloatingAiMenu";
import { DocxEigenpalEditorLazy } from "@/components/editors/DocxEigenpalEditorLazy";
import { exportDocxEditor } from "@/components/editors/DocxEigenpalEditor";
import { FortuneSheetExcelEditor } from "@/components/editors/FortuneSheetExcelEditor";
import { Button } from "@/components/ui/button";
import { buildFinalSystemPrompt } from "@/lib/ai/build-system-prompt";
import { requestStructuredNodeTranslation } from "@/lib/ai/structured-process";
import { buildStructuredSystemPrompt } from "@/lib/ai/structured-prompt";
import type { AiAction, DocMode } from "@/lib/ai/types";
import { cloneFile } from "@/lib/document/clone-file";
import {
  extractDocxNodesFromFile,
  injectDocxNodesViaXml,
  type DocxXmlTextNode,
} from "@/lib/document/docx-client-pipeline";
import {
  ACCEPT_DOCUMENT_TYPES,
  detectDocumentKind,
  type DocumentKind,
} from "@/lib/document/detect-kind";
import { createOutputReadyGate } from "@/lib/editor/clone-and-wait";
import {
  materializeAllPages,
  waitForDocxEditorDocumentReady,
} from "@/lib/editor/docx-paragraph-inject";
import {
  extractDocxTextNodes,
  extractExcelTextNodes,
  injectDocxTranslatedNodes,
  injectTranslatedNodes,
  type TextNodeEntry,
} from "@/lib/editor/text-node-map";
import {
  applyExcelAnchor,
  applyWordAnchor,
  captureExcelAnchor,
  captureWordAnchor,
  type SelectionAnchor,
} from "@/lib/editor/selection-anchor";
import type { TermEntry } from "@/lib/terminology/types";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { cn } from "@/lib/utils";

type TripleColumnWorkspaceProps = {
  mode: DocMode;
  terms: TermEntry[];
  onProcessingChange?: (isProcessing: boolean) => void;
  onDocumentChange?: (hasDocument: boolean) => void;
};

export type TripleColumnWorkspaceHandle = {
  runBulkAction: (action: AiAction, additionalInstruction: string) => Promise<void>;
  hasDocument: boolean;
};

type StreamSession = {
  anchorKey: string;
  lastApplied: string;
};

function anchorKey(anchor: SelectionAnchor): string {
  if (anchor.type === "word") {
    return `word:${anchor.paraId ?? "na"}:${anchor.selectedText}`;
  }
  return `excel:${anchor.row}:${anchor.column}:${anchor.selectedText}`;
}

function downloadBuffer(buffer: ArrayBuffer, fileName: string, mimeType: string) {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const TripleColumnWorkspace = forwardRef<TripleColumnWorkspaceHandle, TripleColumnWorkspaceProps>(
  function TripleColumnWorkspace({ mode, terms, onProcessingChange, onDocumentChange }, ref) {
    const apiKey = useSettingsStore((state) => state.apiKey);
    const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
    const modelName = useSettingsStore((state) => state.modelName);
    const designModePrompt = useSettingsStore((state) => state.designModePrompt);
    const feedbackModePrompt = useSettingsStore((state) => state.feedbackModePrompt);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const sourceShellRef = useRef<HTMLDivElement>(null);
    const outputGateRef = useRef(createOutputReadyGate());
    const bulkAbortRef = useRef<AbortController | null>(null);

    const sourceDocxRef = useRef<DocxEditorRef | null>(null);
    const outputDocxRef = useRef<DocxEditorRef | null>(null);
    const sourceExcelRef = useRef<WorkbookInstance | null>(null);
    const outputExcelRef = useRef<WorkbookInstance | null>(null);
    const streamSessionRef = useRef<StreamSession | null>(null);
    const textNodeRegistryRef = useRef<TextNodeEntry[]>([]);

    const [sourceFile, setSourceFile] = useState<File | null>(null);
    const [outputFile, setOutputFile] = useState<File | null>(null);
    const [outputEditorKey, setOutputEditorKey] = useState(0);
    const [documentKind, setDocumentKind] = useState<DocumentKind>(null);
    const [fileName, setFileName] = useState<string | null>(null);
    const [sourceSheets, setSourceSheets] = useState<Sheet[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);

    const setProcessing = (value: boolean) => {
      setIsBulkProcessing(value);
      onProcessingChange?.(value);
    };

    const handleUploadClick = () => {
      setError(null);
      fileInputRef.current?.click();
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const kind = detectDocumentKind(file);
      if (!kind) {
        setError("请上传 .docx 或 .xlsx 文件");
        return;
      }

      try {
        const cloned = await cloneFile(file);
        setSourceFile(file);
        setOutputFile(cloned);
        setDocumentKind(kind);
        setFileName(file.name);
        setSourceSheets([]);
        textNodeRegistryRef.current = [];
        setError(null);
        streamSessionRef.current = null;
        sourceDocxRef.current = null;
        outputDocxRef.current = null;
        sourceExcelRef.current = null;
        outputExcelRef.current = null;
        onDocumentChange?.(true);
      } catch {
        setError("文件读取失败，请重试");
      }
    };

    const handleCaptureAnchor = useCallback((): SelectionAnchor | null => {
      const selectedText = window.getSelection()?.toString().trim() ?? "";
      if (!selectedText) return null;

      if (documentKind === "docx" && sourceDocxRef.current) {
        return captureWordAnchor(sourceDocxRef.current, selectedText);
      }

      if (documentKind === "xlsx" && sourceExcelRef.current) {
        return captureExcelAnchor(sourceExcelRef.current, selectedText);
      }

      return null;
    }, [documentKind]);

    const handleStreamToOutput = useCallback((anchor: SelectionAnchor, text: string) => {
      const key = anchorKey(anchor);
      const session = streamSessionRef.current;

      if (!session || session.anchorKey !== key) {
        streamSessionRef.current = { anchorKey: key, lastApplied: "" };
      }

      const currentSession = streamSessionRef.current!;
      const searchText = currentSession.lastApplied || anchor.selectedText;

      let success = false;
      if (anchor.type === "word" && outputDocxRef.current) {
        success = applyWordAnchor(
          outputDocxRef.current,
          { ...anchor, selectedText: searchText },
          text,
        );
      } else if (anchor.type === "excel" && outputExcelRef.current) {
        success = applyExcelAnchor(
          outputExcelRef.current,
          { ...anchor, selectedText: searchText },
          text,
        );
      }

      if (success) {
        currentSession.lastApplied = text;
      }
    }, []);

    const runBulkAction = useCallback(
      async (action: AiAction, additionalInstruction: string) => {
        if (!documentKind || !sourceFile) {
          setError("请先导入文档");
          return;
        }

        bulkAbortRef.current?.abort();
        const controller = new AbortController();
        bulkAbortRef.current = controller;

        setProcessing(true);
        setError(null);

        try {
          let extracted: { nodes: TextNodeEntry[]; map: Record<string, string> };

          if (documentKind === "docx") {
            extracted = await extractDocxNodesFromFile(sourceFile);
          } else {
            extracted = extractExcelTextNodes(sourceSheets);
          }

          if (!extracted.nodes.length) {
            setError("未找到可处理的文本节点，请确认文档已加载完成");
            return;
          }

          textNodeRegistryRef.current = extracted.nodes;

          const basePrompt = buildFinalSystemPrompt({
            mode,
            action,
            additionalInstruction,
            glossary: terms,
            settings: { designModePrompt, feedbackModePrompt },
          });
          const systemPrompt = buildStructuredSystemPrompt(basePrompt, action);

          // 2. 确保右侧编辑器就绪（展示用；Word 注入走 XML，不依赖 paraId 同步）
          if (documentKind === "docx") {
            if (!outputDocxRef.current) {
              const cloned = await outputGateRef.current.cloneSourceToOutput(sourceFile);
              setOutputFile(cloned);
              setOutputEditorKey((key) => key + 1);
              await outputGateRef.current.waitForOutputReady("docx");
            }
            await waitForDocxEditorDocumentReady(outputDocxRef.current);
          } else if (!outputExcelRef.current) {
            const cloned = await outputGateRef.current.cloneSourceToOutput(sourceFile);
            setOutputFile(cloned);
            setOutputEditorKey((key) => key + 1);
            await outputGateRef.current.waitForOutputReady("xlsx");
          }

          if (controller.signal.aborted) return;

          // 3. 结构化 JSON 请求
          const translatedMap = await requestStructuredNodeTranslation(
            {
              nodeMap: extracted.map,
              action,
              mode,
              systemPrompt,
              glossary: terms,
              apiKey: apiKey || undefined,
              apiBaseUrl: apiBaseUrl || undefined,
              modelName: modelName || undefined,
            },
            controller.signal,
          );

          if (controller.signal.aborted) return;

          // 4. 按 key 精准注入文本
          let applied = 0;
          let failed: string[] = [];
          let skipped = 0;

          if (documentKind === "docx" && sourceFile) {
            const xmlNodes = extracted.nodes as DocxXmlTextNode[];

            try {
              const xmlResult = await injectDocxNodesViaXml(
                sourceFile,
                xmlNodes,
                translatedMap,
              );

              if (xmlResult.buffer.byteLength > 0 && outputDocxRef.current) {
                await outputDocxRef.current.loadDocumentBuffer(xmlResult.buffer);
                await materializeAllPages(outputDocxRef.current);
              }

              applied = xmlResult.appliedCount;
              failed = xmlNodes
                .filter((node) => translatedMap[node.key] !== node.text)
                .filter((node) => xmlResult.skippedIds.includes(node.blockId))
                .map((node) => node.key);

              skipped = xmlNodes.filter(
                (node) =>
                  translatedMap[node.key] !== undefined &&
                  translatedMap[node.key] === node.text,
              ).length;
            } catch (xmlError) {
              // XML 注入失败时回退到编辑器 API
              const docxResult = await injectDocxTranslatedNodes({
                sourceEditor: sourceDocxRef.current,
                outputEditor: outputDocxRef.current,
                sourceFile,
                registry: extractDocxTextNodes(sourceDocxRef.current).nodes,
                translatedMap,
              });
              applied = docxResult.applied;
              failed = docxResult.failed;
              skipped = docxResult.skipped;

              if (applied === 0) {
                const xmlMessage =
                  xmlError instanceof Error ? xmlError.message : "XML 注入失败";
                setError(`文本注入失败（${xmlMessage}）`);
                return;
              }
            }
          } else {
            const excelResult = injectTranslatedNodes({
              kind: documentKind,
              registry: extracted.nodes,
              translatedMap,
              outputDocx: outputDocxRef.current,
              outputExcel: outputExcelRef.current,
            });
            applied = excelResult.applied;
            failed = excelResult.failed;
            skipped = excelResult.skipped ?? 0;
          }

          if (applied === 0) {
            const skippedCount = skipped ?? 0;
            if (skippedCount > 0 && failed.length === 0) {
              setError("AI 返回内容与原文相同，未产生可注入的变更");
              return;
            }
            const hint = failed.length
              ? `失败节点：${failed.slice(0, 5).join(", ")}`
              : "未能在处理后文档中定位文本节点";
            setError(`文本注入失败（${hint}）`);
            return;
          }

          if (failed.length > 0) {
            setError(`已完成 ${applied} 处替换，${failed.length} 处失败（${failed.slice(0, 3).join(", ")}）`);
          } else {
            setError(null);
          }
        } catch (bulkError) {
          if (!controller.signal.aborted) {
            outputGateRef.current.cancelOutputReady();
            const message = bulkError instanceof Error ? bulkError.message : "批量处理失败";
            setError(message);
          }
        } finally {
          setProcessing(false);
        }
      },
      [
        apiBaseUrl,
        apiKey,
        designModePrompt,
        documentKind,
        feedbackModePrompt,
        mode,
        modelName,
        onProcessingChange,
        sourceFile,
        sourceSheets,
        terms,
      ],
    );

    useImperativeHandle(
      ref,
      () => ({
        runBulkAction,
        hasDocument: Boolean(sourceFile && documentKind),
      }),
      [documentKind, runBulkAction, sourceFile],
    );

    const handleExport = async (lossless: boolean) => {
      if (!fileName || !documentKind) return;

      setIsExporting(true);
      setError(null);

      try {
        if (documentKind === "docx") {
          const buffer = await exportDocxEditor(outputDocxRef.current);
          if (!buffer) {
            setError("导出失败：处理后文档尚未就绪");
            return;
          }

          const baseName = fileName.replace(/\.docx$/i, "");
          const suffix = lossless ? "-replaced" : "-processed";
          downloadBuffer(
            buffer,
            `${baseName}${suffix}.docx`,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          );
          return;
        }

        if (documentKind === "xlsx") {
          setError("Excel 原格式导出即将上线；请先在第三栏完成编辑后使用 Word 流程验证");
        }
      } catch (exportError) {
        const message = exportError instanceof Error ? exportError.message : "导出失败";
        setError(message);
      } finally {
        setIsExporting(false);
      }
    };

    const renderEmptyState = (variant: "source" | "output") => (
      <button
        type="button"
        onClick={variant === "source" ? handleUploadClick : undefined}
        disabled={variant === "output"}
        className={cn(
          "flex h-full min-h-[420px] w-full flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-[var(--color-border)] bg-white px-6",
          variant === "source" &&
            "transition-colors hover:border-[var(--color-accent-ring)] hover:bg-[var(--color-accent-subtle)]/20",
          variant === "output" && "cursor-default opacity-80",
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-accent)]">
            <FileTextIcon className="h-5 w-5" />
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-background)] text-[var(--color-accent)]">
            <FileSpreadsheetIcon className="h-5 w-5" />
          </div>
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            {variant === "source" ? "上传 .docx 或 .xlsx 开始" : "等待原始文档导入"}
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            {variant === "source"
              ? "第二栏展示原始文档，第三栏同步呈现 AI 处理结果"
              : "在左侧选中文本后，流式结果将写入此区域"}
          </p>
        </div>
      </button>
    );

    const renderEditor = (variant: "source" | "output") => {
      const file = variant === "source" ? sourceFile : outputFile;
      if (!file || !documentKind) return renderEmptyState(variant);

      if (documentKind === "docx") {
        return (
          <DocxEigenpalEditorLazy
            key={variant === "output" ? `output-docx-${outputEditorKey}` : `source-docx-${file.name}-${file.lastModified}`}
            file={file}
            className="h-full min-h-[480px]"
            onReady={(editor) => {
              if (variant === "source") {
                sourceDocxRef.current = editor;
              } else {
                outputDocxRef.current = editor;
                outputGateRef.current.notifyOutputReady("docx");
              }
            }}
            onError={setError}
          />
        );
      }

      return (
        <FortuneSheetExcelEditor
          key={variant === "output" ? `output-xlsx-${outputEditorKey}` : `source-xlsx-${file.name}-${file.lastModified}`}
          file={file}
          className="h-full min-h-[480px]"
          onReady={(workbook) => {
            if (variant === "source") {
              sourceExcelRef.current = workbook;
            } else {
              outputExcelRef.current = workbook;
              outputGateRef.current.notifyOutputReady("xlsx");
            }
          }}
          onSheetsChange={(sheets) => {
            if (variant === "source") {
              setSourceSheets(sheets);
            }
          }}
          onError={setError}
        />
      );
    };

    return (
      <div className="relative flex min-h-0 min-w-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col border-r border-[var(--color-border)] bg-white">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">原始文档</h2>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                {fileName ?? "输入端 · 保留图片与复杂表格"}
                {isBulkProcessing ? " · AI 批量处理中…" : ""}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleUploadClick}
              disabled={isBulkProcessing}
            >
              <UploadIcon className="h-3.5 w-3.5" />
              {sourceFile ? "重新导入" : "导入文档"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_DOCUMENT_TYPES}
              onChange={(event) => void handleFileChange(event)}
              className="sr-only"
              aria-label="选择 Word 或 Excel 文件"
            />
          </header>

          <div
            ref={sourceShellRef}
            className="scrollbar-thin relative min-h-0 flex-1 overflow-y-auto bg-[var(--color-background)] p-3"
          >
            {renderEditor("source")}
            {sourceFile && !isBulkProcessing && (
              <FloatingAiMenu
                containerRef={sourceShellRef}
                mode={mode}
                glossary={terms}
                onCaptureAnchor={handleCaptureAnchor}
                onStreamToOutput={handleStreamToOutput}
              />
            )}
          </div>
        </section>

        <section className="flex min-w-0 flex-1 flex-col bg-white">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">处理后文档</h2>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                输出端 · 支持流式写入与手动微调
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!outputFile || isExporting || isBulkProcessing}
                onClick={() => void handleExport(false)}
              >
                一键导出
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                disabled={!outputFile || isExporting || isBulkProcessing}
                onClick={() => void handleExport(true)}
              >
                <Replace className="h-3.5 w-3.5" />
                原格式无损替换
              </Button>
            </div>
          </header>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto bg-[var(--color-background)] p-3">
            {renderEditor("output")}
          </div>
        </section>

        {error && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-50 -translate-x-1/2">
            <p
              className="pointer-events-auto rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 shadow-sm"
              role="alert"
            >
              {error}
            </p>
          </div>
        )}
      </div>
    );
  },
);

TripleColumnWorkspace.displayName = "TripleColumnWorkspace";
