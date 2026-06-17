"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookPlusIcon, LanguagesIcon, Loader2Icon, SparklesIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFloatingTextSelection } from "@/hooks/useFloatingTextSelection";
import { streamAiProcess } from "@/lib/ai/stream-client";
import type { AiAction, DocMode } from "@/lib/ai/types";
import type { DocumentKind } from "@/lib/document/detect-kind";
import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { SelectionAnchor } from "@/lib/editor/selection-anchor";
import type { TermEntry } from "@/lib/terminology/types";
import { useTerminologyStore } from "@/stores/useTerminologyStore";
import { cn } from "@/lib/utils";

type MenuPhase = "toolbar" | "processing" | "result" | "add-term";

type FloatingAiMenuProps = {
  containerRef: React.RefObject<HTMLElement | null>;
  shellRef?: React.RefObject<HTMLElement | null>;
  editorRef?: React.RefObject<DocxEditorRef | null>;
  documentKind: DocumentKind;
  mode: DocMode;
  targetLanguage: string;
  glossary?: TermEntry[];
  apiKey?: string;
  apiBaseUrl?: string;
  modelName?: string;
  onCaptureAnchor: () => SelectionAnchor | null;
  onApplyToSelection: (anchor: SelectionAnchor, text: string) => boolean | Promise<boolean>;
  enabled?: boolean;
  selectionTick?: number;
};

export function FloatingAiMenu({
  containerRef,
  shellRef,
  editorRef,
  documentKind,
  mode,
  targetLanguage,
  glossary = [],
  apiKey,
  apiBaseUrl,
  modelName,
  onCaptureAnchor,
  onApplyToSelection,
  enabled = true,
  selectionTick = 0,
}: FloatingAiMenuProps) {
  const addTerm = useTerminologyStore((state) => state.addTerm);

  const [phase, setPhase] = useState<MenuPhase>("toolbar");
  const [action, setAction] = useState<AiAction | null>(null);
  const [resultText, setResultText] = useState("");
  const [applySucceeded, setApplySucceeded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [termSource, setTermSource] = useState("");
  const [termTarget, setTermTarget] = useState("");
  const [termNotice, setTermNotice] = useState<string | null>(null);

  const selectedTextRef = useRef("");
  const anchorRef = useRef<SelectionAnchor | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const { selection, clearSelection, refreshSelection } = useFloatingTextSelection({
    containerRef,
    shellRef,
    editorRef,
    enabled,
    documentKind,
    pinned,
  });

  useEffect(() => {
    if (selectionTick > 0) {
      refreshSelection();
    }
  }, [selectionTick, refreshSelection]);

  const resetMenu = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    anchorRef.current = null;
    setPinned(false);
    setPhase("toolbar");
    setAction(null);
    setResultText("");
    setApplySucceeded(false);
    setError(null);
    setTermSource("");
    setTermTarget("");
    setTermNotice(null);
  }, []);

  useEffect(() => {
    if (selection) {
      selectedTextRef.current = selection.text;
      if (phase === "toolbar") setError(null);
      return;
    }

    if (!pinned) {
      resetMenu();
    }
  }, [selection, pinned, phase, resetMenu]);

  const openAddTerm = useCallback(() => {
    const text = (selectedTextRef.current || selection?.text || "").trim();
    if (!text) return;

    setPinned(true);
    setPhase("add-term");
    setTermSource(text);
    setTermTarget("");
    setTermNotice(null);
    setError(null);
  }, [selection?.text]);

  const handleAddTerm = useCallback(() => {
    const result = addTerm(termSource, termTarget);
    if (result === "invalid") {
      setTermNotice("请填写完整的原文与译文");
      return;
    }

    setTermNotice(result === "updated" ? "已更新已有术语" : "已加入术语库");
    window.setTimeout(() => {
      window.getSelection()?.removeAllRanges();
      clearSelection();
      resetMenu();
    }, 900);
  }, [addTerm, clearSelection, resetMenu, termSource, termTarget]);

  const runAction = useCallback(
    async (nextAction: AiAction) => {
      const text = selectedTextRef.current || selection?.text;
      if (!text) return;

      const anchor = onCaptureAnchor();
      if (!anchor) {
        setError("无法定位选区，请重新选中后重试");
        setPhase("result");
        setPinned(true);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      anchorRef.current = anchor;

      setPinned(true);
      setAction(nextAction);
      setPhase("processing");
      setResultText("");
      setApplySucceeded(false);
      setError(null);

      try {
        const output = await streamAiProcess(
          {
            text,
            action: nextAction,
            mode,
            glossary,
            scope: "local",
            targetLanguage,
            apiKey,
            apiBaseUrl,
            modelName,
          },
          (chunk) => {
            setResultText(chunk);
          },
          controller.signal,
        );
        setResultText(output);
        let writeOk = false;
        if (anchorRef.current) {
          writeOk = await onApplyToSelection(anchorRef.current, output);
        }
        setApplySucceeded(writeOk);
        if (!writeOk) {
          setError("AI 结果未能替换当前选区，请重新选中后重试");
        }
        setPhase("result");
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : "AI 处理失败";
        setError(message);
        setPhase("result");
      }
    },
    [apiBaseUrl, apiKey, glossary, mode, modelName, onApplyToSelection, onCaptureAnchor, selection?.text, targetLanguage],
  );

  const isVisible = enabled && (!!selection || pinned);
  const menuPos = selection;

  if (!isVisible || !menuPos || typeof document === "undefined") {
    return null;
  }

  const menu = (
    <div
      data-floating-ai-menu
      className={cn(
        "pointer-events-auto fixed z-[9999] rounded-lg border border-[var(--color-border)] bg-white shadow-xl",
        phase === "toolbar" ? "p-1" : "min-w-[280px] max-w-[360px] p-0",
      )}
      style={{
        left: menuPos.x,
        top: menuPos.y,
        transform: "translate(-50%, calc(-100% - 8px))",
      }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {phase === "toolbar" ? (
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void runAction("translate")}
          >
            <LanguagesIcon className="h-3.5 w-3.5" />
            局部翻译
          </Button>
          <span className="h-4 w-px bg-[var(--color-border-subtle)]" aria-hidden />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void runAction("polish")}
          >
            <SparklesIcon className="h-3.5 w-3.5" />
            局部优化
          </Button>
          <span className="h-4 w-px bg-[var(--color-border-subtle)]" aria-hidden />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openAddTerm}
          >
            <BookPlusIcon className="h-3.5 w-3.5" />
            加入术语库
          </Button>
        </div>
      ) : phase === "add-term" ? (
        <div className="flex flex-col gap-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-text-primary)]">加入术语库</p>
            <button
              type="button"
              className="rounded p-0.5 text-[var(--color-text-muted)] hover:bg-[var(--color-accent-subtle)] hover:text-[var(--color-text-primary)]"
              onClick={() => {
                window.getSelection()?.removeAllRanges();
                clearSelection();
                resetMenu();
              }}
              aria-label="关闭"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-[10px] font-medium text-[var(--color-text-secondary)]">原文</span>
              <Input
                value={termSource}
                onChange={(event) => setTermSource(event.target.value)}
                placeholder="选中的专有名词"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-medium text-[var(--color-text-secondary)]">译文</span>
              <Input
                value={termTarget}
                onChange={(event) => setTermTarget(event.target.value)}
                placeholder="对应译法"
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleAddTerm();
                  if (event.key === "Escape") resetMenu();
                }}
              />
            </label>
          </div>

          {termNotice && (
            <p
              className={cn(
                "text-[10px]",
                termNotice.includes("已") ? "text-[var(--color-accent)]" : "text-red-600",
              )}
            >
              {termNotice}
            </p>
          )}

          <div className="flex items-center gap-2">
            <Button type="button" size="sm" className="flex-1" onClick={handleAddTerm}>
              添加
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={resetMenu}>
              取消
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-text-primary)]">
              {phase === "processing"
                ? action === "translate"
                  ? `正在翻译为 ${targetLanguage}…`
                  : "正在局部优化…"
                : error
                  ? "写入失败"
                  : applySucceeded
                    ? "已替换选区"
                    : "处理完成"}
            </p>
            <button
              type="button"
              className="rounded p-0.5 text-[var(--color-text-muted)] hover:bg-[var(--color-accent-subtle)] hover:text-[var(--color-text-primary)]"
              onClick={() => {
                window.getSelection()?.removeAllRanges();
                clearSelection();
                resetMenu();
              }}
              aria-label="关闭"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-32 overflow-y-auto rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-2.5 py-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {error ? (
              <p className="text-red-600">{error}</p>
            ) : phase === "processing" && !resultText ? (
              <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                正在生成结果…
              </div>
            ) : (
              <p className="whitespace-pre-wrap">{resultText || "暂无结果"}</p>
            )}
          </div>

          <p className="text-[10px] text-[var(--color-text-muted)]">
            在「处理后文档」中选中文本 → AI 处理 → 直接替换当前选区。表格内误选整格会自动收窄为单句；按住 Shift 拖动可保留大段选区。
          </p>
        </div>
      )}
    </div>
  );

  return createPortal(menu, document.body);
}
