import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import {
  createSelectionChangeHandler,
  getSelectedText,
  getSelectionBoundingRect,
  hasActiveSelection,
  isSelectionWithin,
} from "@eigenpal/docx-editor-core/utils";
import type { EditorView } from "prosemirror-view";
import { readPmSelectionText } from "@/lib/editor/table-selection-utils";

export type DocxSelectionSnapshot = {
  text: string;
  x: number;
  y: number;
};

export function findDocxEditorShell(container: HTMLElement): HTMLElement | null {
  return container.querySelector(".docx-editor-shell, .ep-root") as HTMLElement | null;
}

function selectionInsideContainer(container: HTMLElement): boolean {
  if (isSelectionWithin(container)) return true;
  const shell = findDocxEditorShell(container);
  return shell ? isSelectionWithin(shell) : false;
}

function coordsFromView(
  view: EditorView,
  from: number,
  to: number,
  pointer?: { x: number; y: number } | null,
): { x: number; y: number } | null {
  try {
    const start = view.coordsAtPos(from);
    const end = view.coordsAtPos(to);
    return {
      x: (start.left + end.right) / 2,
      y: Math.max(Math.min(start.top, end.top) - 12, 12),
    };
  } catch {
    if (pointer) {
      return { x: pointer.x, y: Math.max(pointer.y - 12, 12) };
    }
    return null;
  }
}

function readEigenpalDomSelection(
  container: HTMLElement,
  pointer?: { x: number; y: number } | null,
): DocxSelectionSnapshot | null {
  if (!hasActiveSelection() || !selectionInsideContainer(container)) {
    return null;
  }

  const text = getSelectedText().trim();
  if (!text) return null;

  const rect = getSelectionBoundingRect();
  if (rect && (rect.width > 0 || rect.height > 0)) {
    return {
      text,
      x: rect.left + rect.width / 2,
      y: Math.max(rect.top - 12, 12),
    };
  }

  if (pointer) {
    return {
      text,
      x: pointer.x,
      y: Math.max(pointer.y - 12, 12),
    };
  }

  return null;
}

export function readDocxSelectionSnapshot(
  container: HTMLElement,
  editor: DocxEditorRef | null | undefined,
  pointer?: { x: number; y: number } | null,
): DocxSelectionSnapshot | null {
  const domSelection = readEigenpalDomSelection(container, pointer);
  if (domSelection) return domSelection;

  const view = editor?.getEditorRef()?.getView();
  if (view && !view.state.selection.empty) {
    const { from, to } = view.state.selection;
    const text = view.state.doc.textBetween(from, to, "\n", "\0");
    if (text.trim()) {
      const coords = coordsFromView(view, from, to, pointer);
      if (coords) {
        return { text: text.trim(), ...coords };
      }
    }
  }

  const info = editor?.getSelectionInfo();
  if (info?.selectedText?.trim()) {
    const rect = getSelectionBoundingRect();
    if (rect && (rect.width > 0 || rect.height > 0)) {
      return {
        text: info.selectedText.trim(),
        x: rect.left + rect.width / 2,
        y: Math.max(rect.top - 12, 12),
      };
    }
    if (pointer) {
      return {
        text: info.selectedText.trim(),
        x: pointer.x,
        y: Math.max(pointer.y - 12, 12),
      };
    }
  }

  return null;
}

export function subscribeDocxSelectionChanges(
  container: HTMLElement,
  onChange: () => void,
): () => void {
  let attached = false;
  let pollTimer: number | undefined;
  let unsubscribeRects: (() => void) | undefined;

  const attach = (): boolean => {
    if (attached) return true;
    const shell = findDocxEditorShell(container);
    if (!shell) return false;

    unsubscribeRects = createSelectionChangeHandler(shell, () => {
      onChange();
    });
    attached = true;
    onChange();
    return true;
  };

  if (!attach()) {
    pollTimer = window.setInterval(() => {
      if (attach() && pollTimer !== undefined) {
        window.clearInterval(pollTimer);
        pollTimer = undefined;
      }
    }, 400);
  }

  return () => {
    if (pollTimer !== undefined) {
      window.clearInterval(pollTimer);
    }
    unsubscribeRects?.();
  };
}

export function readSelectedTextForAnchor(
  container: HTMLElement,
  editor: DocxEditorRef | null | undefined,
): string {
  const pmText = readPmSelectionText(editor);
  if (pmText) return pmText;

  if (hasActiveSelection() && selectionInsideContainer(container)) {
    const text = getSelectedText().trim();
    if (text) return text;
  }

  const view = editor?.getEditorRef()?.getView();
  if (view && !view.state.selection.empty) {
    const { from, to } = view.state.selection;
    const text = view.state.doc.textBetween(from, to, "\n", "\0").trim();
    if (text) return text;
  }

  const info = editor?.getSelectionInfo();
  if (info?.selectedText?.trim()) {
    return info.selectedText.trim();
  }

  return window.getSelection()?.toString().trim() ?? "";
}
