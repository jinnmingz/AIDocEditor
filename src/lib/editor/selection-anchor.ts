import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";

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

export function captureWordAnchor(
  editor: DocxEditorRef,
  selectedText: string,
): WordSelectionAnchor | null {
  const view = editor.getEditorRef()?.getView();
  const info = editor.getSelectionInfo();

  if (view && !view.state.selection.empty) {
    const { from, to } = view.state.selection;
    const current = view.state.doc.textBetween(from, to, "\n");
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

export function applyWordAnchor(
  editor: DocxEditorRef,
  anchor: WordSelectionAnchor,
  newText: string,
): boolean {
  const view = editor.getEditorRef()?.getView();

  if (view && anchor.pmFrom !== undefined && anchor.pmTo !== undefined) {
    try {
      const docSize = view.state.doc.content.size;
      if (anchor.pmFrom <= docSize && anchor.pmTo <= docSize) {
        view.dispatch(view.state.tr.insertText(newText, anchor.pmFrom, anchor.pmTo));
        return true;
      }
    } catch {
      // fall through to paraId search
    }
  }

  if (anchor.paraId) {
    return editor.proposeChange({
      paraId: anchor.paraId,
      search: anchor.selectedText,
      replaceWith: newText,
      author: "AudioDoc AI",
    });
  }

  const info = editor.getSelectionInfo();
  if (info?.paraId) {
    return editor.proposeChange({
      paraId: info.paraId,
      search: anchor.selectedText,
      replaceWith: newText,
      author: "AudioDoc AI",
    });
  }

  return false;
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
