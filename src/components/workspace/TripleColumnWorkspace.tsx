"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import {
  ArrowLeftToLine,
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
} from "@/lib/document/detect-kind";
import {
  WORKSPACE_SESSION_VERSION,
  type PersistedWorkspaceSession,
} from "@/lib/document/workspace-session";
import { createOutputReadyGate } from "@/lib/editor/clone-and-wait";
import { exportFortuneSheetsToXlsxFile } from "@/lib/fortune-sheet/fortune-to-xlsx";
import {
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
  applyLocalWordSelection,
  applyWordAnchor,
  captureExcelAnchor,
  captureWordAnchor,
  resolveWordAnchorRange,
  type SelectionAnchor,
} from "@/lib/editor/selection-anchor";
import { getSelectedTextInColumn } from "@/lib/editor/column-selection-utils";
import { readSelectedTextForAnchor } from "@/lib/editor/docx-selection-utils";
import { normalizeTableSelectionForLocalAi, readPmSelectionText, resolveTableSentenceAtPointer } from "@/lib/editor/table-selection-utils";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useTerminologyStore } from "@/stores/useTerminologyStore";
import { useDocumentWorkspaceStore } from "@/stores/useDocumentWorkspaceStore";
import { cn } from "@/lib/utils";

type TripleColumnWorkspaceProps = {
  mode: DocMode;
  onProcessingChange?: (isProcessing: boolean) => void;
};

type SaveStatus =
  | { state: "idle" }
  | { state: "saving"; message: string }
  | { state: "saved"; message: string }
  | { state: "error"; message: string };

export type TripleColumnWorkspaceHandle = {
  runBulkAction: (action: AiAction, additionalInstruction: string) => Promise<void>;
  hasDocument: boolean;
};

function downloadBuffer(buffer: ArrayBuffer, fileName: string, mimeType: string) {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function createDocxFileFromBuffer(buffer: ArrayBuffer, fileName: string): File {
  return new File([buffer], fileName.toLowerCase().endsWith(".docx") ? fileName : `${fileName}.docx`, {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export const TripleColumnWorkspace = forwardRef<TripleColumnWorkspaceHandle, TripleColumnWorkspaceProps>(
  function TripleColumnWorkspace({ mode, onProcessingChange }, ref) {
    const terms = useTerminologyStore((state) => state.terms);
    const sourceFile = useDocumentWorkspaceStore((state) => state.sourceFile);
    const outputFile = useDocumentWorkspaceStore((state) => state.outputFile);
    const outputEditorKey = useDocumentWorkspaceStore((state) => state.outputEditorKey);
    const documentKind = useDocumentWorkspaceStore((state) => state.documentKind);
    const fileName = useDocumentWorkspaceStore((state) => state.fileName);
    const sourceSheets = useDocumentWorkspaceStore((state) => state.sourceSheets);
    const loadDocument = useDocumentWorkspaceStore((state) => state.loadDocument);
    const setOutputFile = useDocumentWorkspaceStore((state) => state.setOutputFile);
    const bumpOutputEditorKey = useDocumentWorkspaceStore((state) => state.bumpOutputEditorKey);
    const setSourceSheets = useDocumentWorkspaceStore((state) => state.setSourceSheets);
    const replaceDocumentPair = useDocumentWorkspaceStore((state) => state.replaceDocumentPair);
    const persistSession = useDocumentWorkspaceStore((state) => state.persistSession);
    const hydrateFromDisk = useDocumentWorkspaceStore((state) => state.hydrateFromDisk);
    const registerSnapshotHandler = useDocumentWorkspaceStore((state) => state.registerSnapshotHandler);
    const isHydrating = useDocumentWorkspaceStore((state) => state.isHydrating);
    const apiKey = useSettingsStore((state) => state.apiKey);
    const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
    const modelName = useSettingsStore((state) => state.modelName);
    const targetLanguage = useSettingsStore((state) => state.targetLanguage);
    const designModePrompt = useSettingsStore((state) => state.designModePrompt);
    const feedbackModePrompt = useSettingsStore((state) => state.feedbackModePrompt);
    const translateIronRulesPrompt = useSettingsStore((state) => state.translateIronRulesPrompt);
    const polishIronRulesPrompt = useSettingsStore((state) => state.polishIronRulesPrompt);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const sourceShellRef = useRef<HTMLDivElement>(null);
    const sourceColumnRef = useRef<HTMLElement>(null);
    const outputShellRef = useRef<HTMLDivElement>(null);
    const outputColumnRef = useRef<HTMLElement>(null);
    const outputGateRef = useRef(createOutputReadyGate());
    const bulkAbortRef = useRef<AbortController | null>(null);

    const sourceDocxRef = useRef<DocxEditorRef | null>(null);
    const outputDocxRef = useRef<DocxEditorRef | null>(null);
    const sourceExcelRef = useRef<WorkbookInstance | null>(null);
    const outputExcelRef = useRef<WorkbookInstance | null>(null);
    const textNodeRegistryRef = useRef<TextNodeEntry[]>([]);

    const [selectionTick, setSelectionTick] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    const [isReplacingToSource, setIsReplacingToSource] = useState(false);
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    const [completionNotice, setCompletionNotice] = useState<{
      message: string;
      fading: boolean;
    } | null>(null);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>({ state: "idle" });
    const completionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const snapshotInFlightRef = useRef<Promise<boolean> | null>(null);
    const hydratedRef = useRef(false);

    const showSaveStatus = useCallback((status: SaveStatus) => {
      if (saveStatusTimerRef.current) {
        clearTimeout(saveStatusTimerRef.current);
        saveStatusTimerRef.current = null;
      }

      setSaveStatus(status);

      if (status.state === "saved" || status.state === "error") {
        saveStatusTimerRef.current = setTimeout(() => {
          setSaveStatus({ state: "idle" });
          saveStatusTimerRef.current = null;
        }, status.state === "saved" ? 2200 : 5000);
      }
    }, []);

    const buildSessionSnapshot = useCallback(async (): Promise<PersistedWorkspaceSession | null> => {
      if (!documentKind || !fileName) return null;

      if (documentKind === "docx") {
        let sourceBuffer = await exportDocxEditor(sourceDocxRef.current);
        let outputBuffer = await exportDocxEditor(outputDocxRef.current);

        if (!sourceBuffer && sourceFile) {
          sourceBuffer = await sourceFile.arrayBuffer();
        }
        if (!outputBuffer && outputFile) {
          outputBuffer = await outputFile.arrayBuffer();
        }

        if (!sourceBuffer || !outputBuffer) return null;

        return {
          version: WORKSPACE_SESSION_VERSION,
          documentKind: "docx",
          fileName,
          outputEditorKey,
          sourceBuffer,
          outputBuffer,
          savedAt: Date.now(),
        };
      }

      const outputSheets = outputExcelRef.current?.getAllSheets();
      const sourceSheetsData = sourceExcelRef.current?.getAllSheets();

      let nextSourceFile = sourceFile;
      let nextOutputFile = outputFile;

      if (outputSheets?.length) {
        nextOutputFile = await exportFortuneSheetsToXlsxFile(outputSheets, fileName);
      }
      if (sourceSheetsData?.length) {
        nextSourceFile = await exportFortuneSheetsToXlsxFile(sourceSheetsData, fileName);
      }

      if (!nextSourceFile || !nextOutputFile) return null;

      return {
        version: WORKSPACE_SESSION_VERSION,
        documentKind: "xlsx",
        fileName,
        outputEditorKey,
        sourceBuffer: await nextSourceFile.arrayBuffer(),
        outputBuffer: await nextOutputFile.arrayBuffer(),
        savedAt: Date.now(),
      };
    }, [documentKind, fileName, outputEditorKey, outputFile, sourceFile]);

    const snapshotSession = useCallback(async (options?: { syncMemory?: boolean }): Promise<boolean> => {
      if (snapshotInFlightRef.current) {
        return snapshotInFlightRef.current;
      }

      const syncMemory = options?.syncMemory ?? true;

      const task = (async () => {
        try {
          showSaveStatus({ state: "saving", message: "正在自动保存…" });
          const session = await buildSessionSnapshot();
          if (!session) {
            showSaveStatus({ state: "idle" });
            return false;
          }
          await persistSession(session, { syncMemory });
          showSaveStatus({ state: "saved", message: "已自动保存" });
          return true;
        } catch (saveError) {
          const message = saveError instanceof Error ? saveError.message : "自动保存失败";
          showSaveStatus({ state: "error", message: `自动保存失败：${message}` });
          return false;
        }
      })();

      snapshotInFlightRef.current = task;
      try {
        return await task;
      } finally {
        snapshotInFlightRef.current = null;
      }
    }, [buildSessionSnapshot, persistSession, showSaveStatus]);

    const persistWorkspaceQuietly = useCallback(async (): Promise<boolean> => {
      return snapshotSession({ syncMemory: false });
    }, [snapshotSession]);

    const persistWorkspaceQuietlyWithOutputBuffer = useCallback(
      async (outputBuffer: ArrayBuffer): Promise<boolean> => {
        if (!documentKind || !fileName) return false;

        let sourceBuffer = documentKind === "docx" ? await exportDocxEditor(sourceDocxRef.current) : null;
        if (!sourceBuffer && sourceFile) {
          sourceBuffer = await sourceFile.arrayBuffer();
        }
        if (!sourceBuffer) return false;

        try {
          showSaveStatus({ state: "saving", message: "正在自动保存…" });
          await persistSession(
            {
              version: WORKSPACE_SESSION_VERSION,
              documentKind,
              fileName,
              outputEditorKey,
              sourceBuffer,
              outputBuffer,
              savedAt: Date.now(),
            },
            { syncMemory: false },
          );
          showSaveStatus({ state: "saved", message: "已自动保存" });
          return true;
        } catch (saveError) {
          const message = saveError instanceof Error ? saveError.message : "自动保存失败";
          showSaveStatus({ state: "error", message: `自动保存失败：${message}` });
          return false;
        }
      },
      [documentKind, fileName, outputEditorKey, persistSession, showSaveStatus, sourceFile],
    );

    useEffect(() => {
      if (hydratedRef.current) return;
      hydratedRef.current = true;
      void hydrateFromDisk();
    }, [hydrateFromDisk]);

    useEffect(() => {
      registerSnapshotHandler(snapshotSession);
      return () => registerSnapshotHandler(null);
    }, [registerSnapshotHandler, snapshotSession]);

    useEffect(() => {
      return () => {
        void snapshotSession({ syncMemory: true });
      };
    }, [snapshotSession]);

    useEffect(() => {
      const handlePageHide = () => {
        void snapshotSession({ syncMemory: false });
      };

      window.addEventListener("pagehide", handlePageHide);
      return () => window.removeEventListener("pagehide", handlePageHide);
    }, [snapshotSession]);

    useEffect(() => {
      const handleVisibilityChange = () => {
        if (document.visibilityState === "hidden") {
          void snapshotSession({ syncMemory: false });
        }
      };

      document.addEventListener("visibilitychange", handleVisibilityChange);
      return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
    }, [snapshotSession]);

    const showCompletionNotice = useCallback((action: AiAction) => {
      if (completionTimerRef.current) {
        clearTimeout(completionTimerRef.current);
        completionTimerRef.current = null;
      }

      const message = action === "translate" ? "翻译完成" : "润色完成";
      setCompletionNotice({ message, fading: false });

      completionTimerRef.current = setTimeout(() => {
        setCompletionNotice((current) => (current ? { ...current, fading: true } : null));
        completionTimerRef.current = setTimeout(() => {
          setCompletionNotice(null);
          completionTimerRef.current = null;
        }, 300);
      }, 3000);
    }, []);

    useEffect(() => {
      return () => {
        if (completionTimerRef.current) {
          clearTimeout(completionTimerRef.current);
        }
        if (saveStatusTimerRef.current) {
          clearTimeout(saveStatusTimerRef.current);
        }
      };
    }, []);

    const setProcessing = useCallback((value: boolean) => {
      setIsBulkProcessing(value);
      onProcessingChange?.(value);
    }, [onProcessingChange]);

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
        await loadDocument({
          sourceFile: file,
          outputFile: cloned,
          documentKind: kind,
          fileName: file.name,
        });
        textNodeRegistryRef.current = [];
        setError(null);
        sourceDocxRef.current = null;
        outputDocxRef.current = null;
        sourceExcelRef.current = null;
        outputExcelRef.current = null;
        setSelectionTick(0);
      } catch {
        setError("文件读取失败，请重试");
      }
    };

    const handleCaptureAnchor = useCallback((): SelectionAnchor | null => {
      if (documentKind === "docx" && outputDocxRef.current) {
        normalizeTableSelectionForLocalAi(outputDocxRef.current);
      }

      let selectedText = "";
      if (documentKind === "docx" && outputDocxRef.current) {
        selectedText = readPmSelectionText(outputDocxRef.current);
        if (!selectedText) {
          selectedText = resolveTableSentenceAtPointer(outputDocxRef.current)?.text ?? "";
        }
      }

      if (!selectedText) {
        selectedText =
          documentKind === "docx" && outputColumnRef.current
            ? getSelectedTextInColumn(outputColumnRef.current, outputDocxRef.current) ||
              (outputShellRef.current
                ? readSelectedTextForAnchor(outputShellRef.current, outputDocxRef.current)
                : "")
            : window.getSelection()?.toString().trim() ?? "";
      }

      if (!selectedText) return null;

      if (documentKind === "docx" && outputDocxRef.current) {
        const sentence = resolveTableSentenceAtPointer(outputDocxRef.current);
        const anchor = captureWordAnchor(outputDocxRef.current, selectedText);
        if (!anchor) return null;
        const resolved = resolveWordAnchorRange(outputDocxRef.current, anchor);
        if (sentence && resolved.pmFrom === undefined) {
          return {
            ...resolved,
            selectedText: sentence.text,
            pmFrom: sentence.from,
            pmTo: sentence.to,
          };
        }
        return resolved;
      }

      if (documentKind === "xlsx" && outputExcelRef.current) {
        return captureExcelAnchor(outputExcelRef.current, selectedText);
      }

      return null;
    }, [documentKind]);

    const refreshOutputDocxFromBuffer = useCallback(async (buffer: ArrayBuffer, name: string) => {
      const nextFile = createDocxFileFromBuffer(buffer, name);
      setOutputFile(nextFile);
      bumpOutputEditorKey();
      await outputGateRef.current.waitForOutputReady("docx");
      await waitForDocxEditorDocumentReady(outputDocxRef.current);
      await persistWorkspaceQuietlyWithOutputBuffer(buffer);
    }, [bumpOutputEditorKey, persistWorkspaceQuietlyWithOutputBuffer, setOutputFile]);

    const handleApplyLocalAi = useCallback(async (anchor: SelectionAnchor, text: string): Promise<boolean> => {
      if (anchor.type === "word" && outputDocxRef.current) {
        const wordAnchor = resolveWordAnchorRange(outputDocxRef.current, anchor);

        if (applyWordAnchor(outputDocxRef.current, wordAnchor, text)) {
          const saved = await outputDocxRef.current.save();
          if (saved?.byteLength) {
            const nextFile = createDocxFileFromBuffer(
              saved,
              outputFile?.name ?? sourceFile?.name ?? "document.docx",
            );
            setOutputFile(nextFile);
            await persistWorkspaceQuietlyWithOutputBuffer(saved);
          } else {
            await persistWorkspaceQuietly();
          }
          return true;
        }

        const result = await applyLocalWordSelection(outputDocxRef.current, wordAnchor, text);
        if (result.ok && result.buffer?.byteLength) {
          await refreshOutputDocxFromBuffer(
            result.buffer,
            outputFile?.name ?? sourceFile?.name ?? "document.docx",
          );
          return true;
        }

        return false;
      }

      if (anchor.type === "excel" && outputExcelRef.current) {
        const success = applyExcelAnchor(outputExcelRef.current, anchor, text);
        if (success) {
          await persistWorkspaceQuietly();
        }
        return success;
      }

      return false;
    }, [
      outputFile?.name,
      persistWorkspaceQuietly,
      persistWorkspaceQuietlyWithOutputBuffer,
      refreshOutputDocxFromBuffer,
      setOutputFile,
      sourceFile?.name,
    ]);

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
            settings: { designModePrompt, feedbackModePrompt, targetLanguage },
          });
          const ironRulesPrompt =
            action === "translate" ? translateIronRulesPrompt : polishIronRulesPrompt;
          const systemPrompt = buildStructuredSystemPrompt(basePrompt, ironRulesPrompt);

          // 2. 确保右侧编辑器就绪（展示用；Word 注入走 XML，不依赖 paraId 同步）
          if (documentKind === "docx") {
            if (!outputDocxRef.current) {
              const cloned = await outputGateRef.current.cloneSourceToOutput(sourceFile);
              setOutputFile(cloned);
              bumpOutputEditorKey();
              await outputGateRef.current.waitForOutputReady("docx");
            }
            await waitForDocxEditorDocumentReady(outputDocxRef.current);
          } else if (!outputExcelRef.current) {
            const cloned = await outputGateRef.current.cloneSourceToOutput(sourceFile);
            setOutputFile(cloned);
            bumpOutputEditorKey();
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
              targetLanguage,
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

              if (xmlResult.buffer.byteLength > 0) {
                await refreshOutputDocxFromBuffer(
                  xmlResult.buffer,
                  outputFile?.name ?? sourceFile.name,
                );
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

              if (applied > 0 && outputDocxRef.current) {
                const saved = await outputDocxRef.current.save();
                if (saved?.byteLength) {
                  await refreshOutputDocxFromBuffer(saved, outputFile?.name ?? sourceFile.name);
                }
              }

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

          if (!controller.signal.aborted) {
            await persistWorkspaceQuietly();
            showCompletionNotice(action);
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
        bumpOutputEditorKey,
        designModePrompt,
        documentKind,
        feedbackModePrompt,
        mode,
        modelName,
        outputFile,
        persistWorkspaceQuietly,
        polishIronRulesPrompt,
        refreshOutputDocxFromBuffer,
        setOutputFile,
        setProcessing,
        sourceFile,
        sourceSheets,
        targetLanguage,
        terms,
        translateIronRulesPrompt,
        showCompletionNotice,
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

    const handleReplaceToSource = async () => {
      if (!documentKind || !fileName || !outputFile) return;

      setIsReplacingToSource(true);
      setError(null);

      try {
        let newSourceFile: File;

        if (documentKind === "docx") {
          const buffer = await exportDocxEditor(outputDocxRef.current);
          if (!buffer) {
            setError("替换失败：处理后文档尚未就绪");
            return;
          }

          newSourceFile = new File([buffer], fileName, {
            type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            lastModified: Date.now(),
          });
        } else {
          const sheets = outputExcelRef.current?.getAllSheets();
          if (!sheets?.length) {
            setError("替换失败：处理后表格尚未就绪");
            return;
          }

          newSourceFile = await exportFortuneSheetsToXlsxFile(sheets, fileName);
        }

        const newOutputFile = await cloneFile(newSourceFile);

        sourceDocxRef.current = null;
        outputDocxRef.current = null;
        sourceExcelRef.current = null;
        outputExcelRef.current = null;
        textNodeRegistryRef.current = [];
        setSelectionTick(0);

        await replaceDocumentPair(newSourceFile, newOutputFile);
      } catch (replaceError) {
        const message = replaceError instanceof Error ? replaceError.message : "替换到原始文档失败";
        setError(message);
      } finally {
        setIsReplacingToSource(false);
      }
    };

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
              : "一键翻译/润色后，在此栏选中文本进行局部微调"}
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
            onSelectionChange={
              variant === "output"
                ? () => setSelectionTick((tick) => tick + 1)
                : undefined
            }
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
        {isHydrating ? (
          <div className="flex min-w-0 flex-1 items-center justify-center bg-[var(--color-background)] px-6">
            <p className="text-sm text-[var(--color-text-muted)]">正在恢复上次工作区…</p>
          </div>
        ) : (
          <>
        <section
          ref={sourceColumnRef}
          className="flex min-w-0 flex-1 flex-col border-r border-[var(--color-border)] bg-white"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">原始文档</h2>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                {fileName ?? "输入端 · 保留图片与复杂表格"}
                {isBulkProcessing ? (
                  <span className="font-medium text-red-600"> · AI 批量处理中…</span>
                ) : null}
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
          </div>
        </section>

        <section ref={outputColumnRef} className="flex min-w-0 flex-1 flex-col bg-white">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">处理后文档</h2>
              <p className="truncate text-xs text-[var(--color-text-muted)]">
                输出端 · 局部翻译/润色与手动微调
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!outputFile || isReplacingToSource || isExporting || isBulkProcessing}
                onClick={() => void handleReplaceToSource()}
              >
                <ArrowLeftToLine className="h-3.5 w-3.5" />
                替换到原始文档
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!outputFile || isReplacingToSource || isExporting || isBulkProcessing}
                onClick={() => void handleExport(false)}
              >
                一键导出
              </Button>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                disabled={!outputFile || isReplacingToSource || isExporting || isBulkProcessing}
                onClick={() => void handleExport(true)}
              >
                <Replace className="h-3.5 w-3.5" />
                原格式无损替换
              </Button>
            </div>
          </header>

          <div
            ref={outputShellRef}
            className="scrollbar-thin relative min-h-0 flex-1 overflow-y-auto bg-[var(--color-background)] p-3"
          >
            {renderEditor("output")}
            {outputFile && !isBulkProcessing && (
              <FloatingAiMenu
                containerRef={outputColumnRef}
                shellRef={outputShellRef}
                editorRef={outputDocxRef}
                documentKind={documentKind}
                mode={mode}
                targetLanguage={targetLanguage}
                glossary={terms}
                apiKey={apiKey}
                apiBaseUrl={apiBaseUrl}
                modelName={modelName}
                onCaptureAnchor={handleCaptureAnchor}
                onApplyToSelection={handleApplyLocalAi}
                selectionTick={selectionTick}
              />
            )}
          </div>
        </section>

        {completionNotice && (
          <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center">
            <div
              className={cn(
                "rounded-xl border border-[var(--color-border)] bg-white px-8 py-5 shadow-xl transition-opacity duration-300",
                completionNotice.fading ? "opacity-0" : "opacity-100",
              )}
              role="status"
              aria-live="polite"
            >
              <p className="text-base font-semibold text-[var(--color-text-primary)]">
                {completionNotice.message}
              </p>
            </div>
          </div>
        )}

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

        {saveStatus.state !== "idle" && (
          <div className="pointer-events-none absolute bottom-4 right-4 z-40">
            <p
              className={cn(
                "rounded-lg border px-3 py-2 text-xs shadow-sm",
                saveStatus.state === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-[var(--color-border)] bg-white text-[var(--color-text-secondary)]",
              )}
              role={saveStatus.state === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {saveStatus.message}
            </p>
          </div>
        )}
          </>
        )}
      </div>
    );
  },
);

TripleColumnWorkspace.displayName = "TripleColumnWorkspace";
