"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LanguagesIcon, Loader2Icon, SparklesIcon, XIcon } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useFloatingTextSelection } from "@/hooks/useFloatingTextSelection";
import { streamAiProcess } from "@/lib/ai/stream-client";
import type { AiAction, DocMode } from "@/lib/ai/types";
import type { SelectionAnchor } from "@/lib/editor/selection-anchor";
import type { TermEntry } from "@/lib/terminology/types";
import { cn } from "@/lib/utils";

type MenuPhase = "toolbar" | "processing" | "result";

type FloatingAiMenuProps = {
  containerRef: React.RefObject<HTMLElement | null>;
  mode: DocMode;
  glossary?: TermEntry[];
  onCaptureAnchor: () => SelectionAnchor | null;
  onStreamToOutput: (anchor: SelectionAnchor, text: string) => void;
  enabled?: boolean;
};

export function FloatingAiMenu({
  containerRef,
  mode,
  glossary = [],
  onCaptureAnchor,
  onStreamToOutput,
  enabled = true,
}: FloatingAiMenuProps) {
  const { selection, clearSelection } = useFloatingTextSelection({ containerRef, enabled });
  const [phase, setPhase] = useState<MenuPhase>("toolbar");
  const [action, setAction] = useState<AiAction | null>(null);
  const [resultText, setResultText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selectedTextRef = useRef("");
  const anchorRef = useRef<SelectionAnchor | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const resetMenu = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    anchorRef.current = null;
    setPhase("toolbar");
    setAction(null);
    setResultText("");
    setError(null);
  }, []);

  useEffect(() => {
    if (!selection) {
      resetMenu();
      return;
    }

    selectedTextRef.current = selection.text;
  }, [selection, resetMenu]);

  const runAction = useCallback(
    async (nextAction: AiAction) => {
      const text = selectedTextRef.current || selection?.text;
      if (!text) return;

      const anchor = onCaptureAnchor();
      if (!anchor) {
        setError("无法定位选区，请重新选中后重试");
        setPhase("result");
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      anchorRef.current = anchor;

      setAction(nextAction);
      setPhase("processing");
      setResultText("");
      setError(null);

      try {
        const output = await streamAiProcess(
          { text, action: nextAction, mode, glossary },
          (chunk) => {
            setResultText(chunk);
            if (anchorRef.current) {
              onStreamToOutput(anchorRef.current, chunk);
            }
          },
          controller.signal,
        );
        setResultText(output);
        if (anchorRef.current) {
          onStreamToOutput(anchorRef.current, output);
        }
        setPhase("result");
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : "AI 处理失败";
        setError(message);
        setPhase("result");
      }
    },
    [glossary, mode, onCaptureAnchor, onStreamToOutput, selection?.text],
  );

  const isOpen = enabled && !!selection;

  return (
    <Popover open={isOpen}>
      <PopoverAnchor asChild>
        <span
          aria-hidden
          className="pointer-events-none fixed z-40 h-px w-px"
          style={{
            left: selection?.x ?? 0,
            top: selection?.y ?? 0,
          }}
        />
      </PopoverAnchor>

      <PopoverContent
        side="top"
        align="center"
        className={cn("p-0", phase !== "toolbar" && "min-w-[280px] max-w-[360px]")}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          const target = event.target as Node | null;
          if (target && containerRef.current?.contains(target)) {
            event.preventDefault();
          }
        }}
      >
        {phase === "toolbar" ? (
          <div className="flex items-center gap-0.5 p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void runAction("translate")}
            >
              <LanguagesIcon className="h-3.5 w-3.5" />
              直接翻译
            </Button>
            <span className="h-4 w-px bg-[var(--color-border-subtle)]" aria-hidden />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void runAction("polish")}
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              专业润色
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--color-text-primary)]">
                {phase === "processing"
                  ? action === "translate"
                    ? "正在翻译…"
                    : "正在润色…"
                  : action === "translate"
                    ? "已写入处理区"
                    : "已写入处理区"}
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
                  流式写入第三栏…
                </div>
              ) : (
                <p className="whitespace-pre-wrap">{resultText || "暂无结果"}</p>
              )}
            </div>

            <p className="text-[10px] text-[var(--color-text-muted)]">
              结果已定向渲染至右侧「处理后文档」，可在第三栏继续手动微调。
            </p>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
