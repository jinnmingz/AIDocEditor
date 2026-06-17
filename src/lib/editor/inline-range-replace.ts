import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import {
  applyExcelAnchor,
  applyWordAnchor,
  captureExcelAnchor,
  captureWordAnchor,
  type SelectionAnchor,
} from "@/lib/editor/selection-anchor";

export function replaceViaDomRange(range: Range, newText: string): boolean {
  try {
    const workingRange = range.cloneRange();
    workingRange.deleteContents();
    const textNode = document.createTextNode(newText);
    workingRange.insertNode(textNode);

    const selection = window.getSelection();
    selection?.removeAllRanges();
    const after = document.createRange();
    after.setStartAfter(textNode);
    after.collapse(true);
    selection?.addRange(after);
    return true;
  } catch {
    return false;
  }
}

export function captureInlineAnchor(params: {
  kind: "docx" | "xlsx";
  editor: DocxEditorRef | WorkbookInstance | null;
  selectedText: string;
}): SelectionAnchor | null {
  const { kind, editor, selectedText } = params;
  if (!editor) return null;

  if (kind === "docx") {
    return captureWordAnchor(editor as DocxEditorRef, selectedText);
  }

  return captureExcelAnchor(editor as WorkbookInstance, selectedText);
}

export function applyInlineReplacement(params: {
  kind: "docx" | "xlsx";
  editor: DocxEditorRef | WorkbookInstance | null;
  anchor: SelectionAnchor;
  newText: string;
  savedRange: Range | null;
}): boolean {
  const { kind, editor, anchor, newText, savedRange } = params;

  if (editor) {
    if (kind === "docx" && anchor.type === "word") {
      const applied = applyWordAnchor(editor as DocxEditorRef, anchor, newText);
      if (applied) return true;
    }

    if (kind === "xlsx" && anchor.type === "excel") {
      const applied = applyExcelAnchor(editor as WorkbookInstance, anchor, newText);
      if (applied) return true;
    }
  }

  if (savedRange) {
    return replaceViaDomRange(savedRange, newText);
  }

  return false;
}
