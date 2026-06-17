"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { DocumentKind } from "@/lib/document/detect-kind";
import { readSelectionInColumn } from "@/lib/editor/column-selection-utils";
import { scheduleNormalizeTableSelection } from "@/lib/editor/table-selection-utils";

export type FloatingSelectionState = {
  text: string;
  x: number;
  y: number;
};

type UseFloatingTextSelectionOptions = {
  containerRef: React.RefObject<HTMLElement | null>;
  shellRef?: React.RefObject<HTMLElement | null>;
  editorRef?: React.RefObject<DocxEditorRef | null>;
  enabled?: boolean;
  documentKind?: DocumentKind;
  pinned?: boolean;
};

function readNativeSelection(
  container: HTMLElement,
  pointer?: { x: number; y: number } | null,
): FloatingSelectionState | null {
  const nativeSelection = window.getSelection();
  if (!nativeSelection || nativeSelection.isCollapsed || nativeSelection.rangeCount === 0) {
    return null;
  }

  const text = nativeSelection.toString().trim();
  if (!text) return null;

  const range = nativeSelection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  const columnRect = container.getBoundingClientRect();

  if (rect.width > 0 || rect.height > 0) {
    const overlaps =
      rect.left < columnRect.right &&
      rect.right > columnRect.left &&
      rect.top < columnRect.bottom &&
      rect.bottom > columnRect.top;

    if (overlaps) {
      return {
        text,
        x: rect.left + rect.width / 2,
        y: Math.max(rect.top - 12, 12),
      };
    }
  }

  if (pointer && pointer.x >= columnRect.left && pointer.x <= columnRect.right) {
    return { text, x: pointer.x, y: Math.max(pointer.y - 12, 12) };
  }

  return null;
}

export function useFloatingTextSelection({
  containerRef,
  shellRef,
  editorRef,
  enabled = true,
  documentKind,
  pinned = false,
}: UseFloatingTextSelectionOptions) {
  const [selection, setSelection] = useState<FloatingSelectionState | null>(null);
  const pinnedRef = useRef(pinned);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const shiftHeldRef = useRef(false);
  const normalizingRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  pinnedRef.current = pinned;

  const clearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
  }, []);

  const updateSelection = useCallback(() => {
    const container = containerRef.current;
    if (!container || !enabled) {
      if (!pinnedRef.current) setSelection(null);
      return;
    }

    const pointer = pointerRef.current;

    if (documentKind === "docx") {
      const fromColumn = readSelectionInColumn(container, pointer, editorRef?.current ?? null);
      if (fromColumn) {
        setSelection(fromColumn);
        return;
      }
    } else {
      const native = readNativeSelection(container, pointer);
      if (native) {
        setSelection(native);
        return;
      }
    }

    if (!pinnedRef.current) {
      setSelection(null);
    }
  }, [containerRef, documentKind, editorRef, enabled]);

  const scheduleUpdate = useCallback(
    (delays: number[] = [0, 16, 48, 120]) => {
      clearTimers();
      updateSelection();
      for (const delay of delays) {
        timersRef.current.push(window.setTimeout(updateSelection, delay));
      }
    },
    [clearTimers, updateSelection],
  );

  useEffect(() => {
    if (!enabled) {
      clearSelection();
      return;
    }

    const handlePointerDown = (event: Event) => {
      if (!(event instanceof MouseEvent) || event.button !== 0) return;
      shiftHeldRef.current = event.shiftKey;
      pointerRef.current = { x: event.clientX, y: event.clientY };
    };

    const isInsideLocalAiSurface = (target: EventTarget | null): boolean => {
      const node = target instanceof Node ? target : null;
      if (!node) return false;
      const container = containerRef.current;
      if (container?.contains(node)) return true;
      const shell = shellRef?.current;
      return shell?.contains(node) ?? false;
    };

    const handlePointerUp = (event: Event) => {
      if (!(event instanceof MouseEvent) || event.button !== 0) return;
      if (!isInsideLocalAiSurface(event.target)) return;

      pointerRef.current = { x: event.clientX, y: event.clientY };
      shiftHeldRef.current = event.shiftKey;

      if (documentKind === "docx" && editorRef?.current && !event.shiftKey) {
        normalizingRef.current = true;
        scheduleNormalizeTableSelection(editorRef.current, event.clientX, event.clientY, {
          onComplete: () => {
            normalizingRef.current = false;
            scheduleUpdate([0, 16]);
          },
        });
      }

      scheduleUpdate([0, 50, 120, 200]);
    };

    const handleSelectionChange = () => {
      if (normalizingRef.current) return;
      scheduleUpdate([0, 24, 80]);
    };

    const handleResize = () => scheduleUpdate([0]);
    const handleScroll = () => scheduleUpdate([0]);

    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("mousedown", handlePointerDown, true);
    document.addEventListener("mouseup", handlePointerUp, false);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, true);

    scheduleUpdate([0, 200]);

    return () => {
      clearTimers();
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("mousedown", handlePointerDown, true);
      document.removeEventListener("mouseup", handlePointerUp, false);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [clearSelection, clearTimers, containerRef, documentKind, editorRef, enabled, scheduleUpdate, shellRef]);

  return { selection, clearSelection, refreshSelection: scheduleUpdate };
}
