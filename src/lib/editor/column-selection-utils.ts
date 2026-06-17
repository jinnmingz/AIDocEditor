import {
  getSelectedText,
  getSelectionBoundingRect,
  hasActiveSelection,
} from "@eigenpal/docx-editor-core/utils";
import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import {
  isLikelyWholeCellSelection,
  readPmSelectionText,
  readSentenceTextAtPointer,
} from "@/lib/editor/table-selection-utils";

export type ColumnSelectionSnapshot = {
  text: string;
  x: number;
  y: number;
};

function rectsOverlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function buildSnapshot(
  text: string,
  columnRect: DOMRect,
  selectionRect: DOMRect | null,
  pointer?: { x: number; y: number } | null,
): ColumnSelectionSnapshot | null {
  if (pointer && pointer.x >= columnRect.left && pointer.x <= columnRect.right) {
    return {
      text,
      x: pointer.x,
      y: Math.max(pointer.y - 12, 12),
    };
  }

  if (selectionRect && (selectionRect.width > 0 || selectionRect.height > 0)) {
    if (rectsOverlap(selectionRect, columnRect)) {
      return {
        text,
        x: selectionRect.left + selectionRect.width / 2,
        y: Math.max(selectionRect.top - 12, 12),
      };
    }
  }

  return null;
}

/** 只读选区；表格整格时展示指针处单句，供悬浮窗使用 */
export function readSelectionInColumn(
  columnElement: HTMLElement,
  pointer?: { x: number; y: number } | null,
  editor?: DocxEditorRef | null,
): ColumnSelectionSnapshot | null {
  const columnRect = columnElement.getBoundingClientRect();
  const selectionRect = getSelectionBoundingRect();

  const pmText = readPmSelectionText(editor);
  if (pmText) {
    const snapshot = buildSnapshot(pmText, columnRect, selectionRect, pointer);
    if (snapshot) return snapshot;
  }

  if (editor && isLikelyWholeCellSelection(editor)) {
    const sentenceText = readSentenceTextAtPointer(
      editor,
      pointer?.x,
      pointer?.y,
    );
    if (sentenceText) {
      const snapshot = buildSnapshot(sentenceText, columnRect, selectionRect, pointer);
      if (snapshot) return snapshot;
    }
  }

  if (!hasActiveSelection()) return null;

  const domText = getSelectedText().trim();
  if (!domText || isLikelyWholeCellSelection(editor)) return null;

  return buildSnapshot(domText, columnRect, selectionRect, pointer);
}

export function getSelectedTextInColumn(
  columnElement: HTMLElement,
  editor?: DocxEditorRef | null,
  pointer?: { x: number; y: number } | null,
): string {
  const snapshot = readSelectionInColumn(columnElement, pointer, editor);
  return snapshot?.text ?? "";
}
