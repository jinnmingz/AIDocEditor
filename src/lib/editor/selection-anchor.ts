import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import {
  directReplaceInView,
  findExactTextRangeInView,
  findParagraphByPageContent,
  findTextPositionsInParagraph,
  sanitizeInlineReplaceText,
  textsRoughlyMatch,
} from "@/lib/editor/docx-paragraph-inject";
import { applyLocalWordSelectionViaXml } from "@/lib/editor/local-docx-replace";

export type WordSelectionAnchor = {
  type: "word";
  selectedText: string;
  paraId?: string;
  pmFrom?: number;
  pmTo?: number;
};

export type ExcelSelectionAnchor = {
  type: "excel";
  selectedText: string;
  row: number;
  column: number;
};

export type SelectionAnchor = WordSelectionAnchor | ExcelSelectionAnchor;

export type LocalWordSelectionResult = {
  ok: boolean;
  buffer?: ArrayBuffer;
};

type EigenpalSelectionInfo = {
  paraId?: string;
  selectedText?: string;
  from?: number;
  to?: number;
  pmFrom?: number;
  pmTo?: number;
  selectionFrom?: number;
  selectionTo?: number;
};

function readSelectionInfoPmRange(info: EigenpalSelectionInfo | null | undefined): {
  from: number;
  to: number;
} | null {
  if (!info) return null;

  const from = info.pmFrom ?? info.from ?? info.selectionFrom;
  const to = info.pmTo ?? info.to ?? info.selectionTo;
  if (from === undefined || to === undefined || to <= from) return null;

  return { from, to };
}

export function captureWordAnchor(
  editor: DocxEditorRef,
  selectedText: string,
): WordSelectionAnchor | null {
  const view = editor.getEditorRef()?.getView();
  const info = editor.getSelectionInfo() as EigenpalSelectionInfo | null;

  if (view && !view.state.selection.empty) {
    const { from, to } = view.state.selection;
    const current = view.state.doc.textBetween(from, to, "\n", "\0");
    if (current.trim()) {
      return {
        type: "word",
        selectedText: current,
        paraId: info?.paraId ?? undefined,
        pmFrom: from,
        pmTo: to,
      };
    }
  }

  const infoRange = readSelectionInfoPmRange(info);
  if (info?.selectedText?.trim() && infoRange) {
    return {
      type: "word",
      selectedText: info.selectedText,
      paraId: info.paraId,
      pmFrom: infoRange.from,
      pmTo: infoRange.to,
    };
  }

  if (info?.paraId && info.selectedText?.trim()) {
    return {
      type: "word",
      selectedText: info.selectedText,
      paraId: info.paraId,
    };
  }

  if (selectedText.trim()) {
    return { type: "word", selectedText };
  }

  return null;
}

export function resolveWordAnchorRange(
  editor: DocxEditorRef,
  anchor: WordSelectionAnchor,
): WordSelectionAnchor {
  const view = editor.getEditorRef()?.getView();
  if (!view) return anchor;

  if (anchor.pmFrom !== undefined && anchor.pmTo !== undefined && anchor.pmTo > anchor.pmFrom) {
    const current = view.state.doc.textBetween(anchor.pmFrom, anchor.pmTo, "\n", "\0");
    if (textsRoughlyMatch(current, anchor.selectedText)) {
      return anchor;
    }
  }

  const exact = findExactTextRangeInView(view, anchor.selectedText, anchor.pmFrom);
  if (exact) {
    return {
      ...anchor,
      pmFrom: exact.from,
      pmTo: exact.to,
    };
  }

  if (anchor.paraId) {
    const range = findTextPositionsInParagraph(
      view,
      anchor.paraId,
      anchor.selectedText,
      anchor.pmFrom,
    );
    if (range) {
      return {
        ...anchor,
        pmFrom: range.from,
        pmTo: range.to,
      };
    }
  }

  return anchor;
}

/** @deprecated 请使用 applyLocalWordSelection（XML 注入 + remount） */
export function applyWordAnchor(
  editor: DocxEditorRef,
  anchor: WordSelectionAnchor,
  newText: string,
): boolean {
  const sanitized = sanitizeInlineReplaceText(newText, anchor.selectedText);
  const view = editor.getEditorRef()?.getView();
  if (!view) return false;

  if (!view.state.selection.empty) {
    const { from, to } = view.state.selection;
    const current = view.state.doc.textBetween(from, to, "\n", "\0");
    if (textsRoughlyMatch(current, anchor.selectedText)) {
      return directReplaceInView(view, from, to, sanitized);
    }
  }

  const resolved = resolveWordAnchorRange(editor, anchor);
  if (resolved.pmFrom !== undefined && resolved.pmTo !== undefined) {
    return directReplaceInView(view, resolved.pmFrom, resolved.pmTo, sanitized);
  }

  const exact = findExactTextRangeInView(view, anchor.selectedText, anchor.pmFrom);
  if (exact) {
    return directReplaceInView(view, exact.from, exact.to, sanitized);
  }

  if (anchor.paraId) {
    const range = findTextPositionsInParagraph(view, anchor.paraId, anchor.selectedText, anchor.pmFrom);
    if (range) {
      return directReplaceInView(view, range.from, range.to, sanitized);
    }
  }

  return false;
}

function clearDomSelection() {
  if (typeof window !== "undefined") {
    window.getSelection()?.removeAllRanges();
  }
}

function readParagraphTextHint(editor: DocxEditorRef, anchor: WordSelectionAnchor): string | undefined {
  const view = editor.getEditorRef()?.getView();
  if (view && anchor.pmFrom !== undefined && anchor.pmTo !== undefined) {
    const parts: string[] = [];
    view.state.doc.nodesBetween(anchor.pmFrom, anchor.pmTo, (node, pos) => {
      if (!node.isTextblock) return;
      const blockFrom = pos + 1;
      const blockTo = pos + node.nodeSize - 1;
      parts.push(view.state.doc.textBetween(blockFrom, blockTo, "\n", "\0"));
    });
    if (parts.length) {
      return parts.join("\n");
    }
  }

  if (anchor.paraId) {
    return findParagraphByPageContent(editor, anchor.paraId)?.text;
  }

  return undefined;
}

/**
 * 在「处理后文档」内局部替换：仅走 XML 注入，避免 PM insertText 造成 run 叠字。
 * 调用方需用返回的 buffer remount 输出编辑器（与一键翻译相同）。
 */
export async function applyLocalWordSelection(
  editor: DocxEditorRef,
  anchor: WordSelectionAnchor,
  newText: string,
): Promise<LocalWordSelectionResult> {
  const sanitized = sanitizeInlineReplaceText(newText, anchor.selectedText);
  const paraTextHint = readParagraphTextHint(editor, anchor);

  const result = await applyLocalWordSelectionViaXml(
    editor,
    {
      selectedText: anchor.selectedText,
      paraId: anchor.paraId,
    },
    sanitized,
    paraTextHint,
  );

  clearDomSelection();
  return result;
}

export function captureExcelAnchor(
  workbook: WorkbookInstance,
  selectedText: string,
): ExcelSelectionAnchor | null {
  const ranges = workbook.getSelection();
  if (!ranges?.length) return null;

  const range = ranges[0];
  const row = range.row?.[0];
  const column = range.column?.[0];
  if (row === undefined || column === undefined) return null;

  return {
    type: "excel",
    selectedText,
    row,
    column,
  };
}

export function applyExcelAnchor(
  workbook: WorkbookInstance,
  anchor: ExcelSelectionAnchor,
  newText: string,
): boolean {
  const currentValue = workbook.getCellValue(anchor.row, anchor.column, { type: "v" });
  const currentText = currentValue === null || currentValue === undefined ? "" : String(currentValue);

  if (!currentText) {
    workbook.setCellValue(anchor.row, anchor.column, newText);
    return true;
  }

  const index = currentText.indexOf(anchor.selectedText);
  if (index >= 0) {
    const updated =
      currentText.slice(0, index) +
      newText +
      currentText.slice(index + anchor.selectedText.length);
    workbook.setCellValue(anchor.row, anchor.column, updated);
    return true;
  }

  if (currentText.trim() === anchor.selectedText.trim()) {
    workbook.setCellValue(anchor.row, anchor.column, newText);
    return true;
  }

  workbook.setCellValue(anchor.row, anchor.column, newText);
  return true;
}
