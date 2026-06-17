"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type FloatingSelectionState = {
  text: string;
  x: number;
  y: number;
};

type UseFloatingTextSelectionOptions = {
  containerRef: React.RefObject<HTMLElement | null>;
  enabled?: boolean;
};

function isSelectionInsideContainer(container: HTMLElement, selection: Selection): boolean {
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus) return false;
  return container.contains(anchor) && container.contains(focus);
}

export function useFloatingTextSelection({
  containerRef,
  enabled = true,
}: UseFloatingTextSelectionOptions) {
  const [selection, setSelection] = useState<FloatingSelectionState | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearSelection();
      return;
    }

    const handleSelectionChange = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }

      rafRef.current = requestAnimationFrame(() => {
        const container = containerRef.current;
        const nativeSelection = window.getSelection();

        if (!container || !nativeSelection || nativeSelection.isCollapsed) {
          setSelection(null);
          return;
        }

        if (!isSelectionInsideContainer(container, nativeSelection)) {
          setSelection(null);
          return;
        }

        const text = nativeSelection.toString().trim();
        if (!text) {
          setSelection(null);
          return;
        }

        const range = nativeSelection.rangeCount > 0 ? nativeSelection.getRangeAt(0) : null;
        if (!range) {
          setSelection(null);
          return;
        }

        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          setSelection(null);
          return;
        }

        setSelection({
          text,
          x: rect.left + rect.width / 2,
          y: Math.max(rect.top - 8, 12),
        });
      });
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    window.addEventListener("resize", handleSelectionChange);
    window.addEventListener("scroll", handleSelectionChange, true);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      document.removeEventListener("selectionchange", handleSelectionChange);
      window.removeEventListener("resize", handleSelectionChange);
      window.removeEventListener("scroll", handleSelectionChange, true);
    };
  }, [containerRef, enabled, clearSelection]);

  return { selection, clearSelection };
}
