import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";

export function replaceWordSelection(
  editor: DocxEditorRef,
  selectedText: string,
  newText: string,
): boolean {
  const view = editor.getEditorRef()?.getView();
  if (!view) return false;

  const { from, to, empty } = view.state.selection;
  if (!empty) {
    const current = view.state.doc.textBetween(from, to, "\n");
    if (current.trim()) {
      view.dispatch(view.state.tr.insertText(newText, from, to));
      return true;
    }
  }

  const info = editor.getSelectionInfo();
  if (!info?.paraId || !info.selectedText?.trim()) return false;

  const search = info.selectedText;
  if (search !== selectedText && !search.includes(selectedText)) return false;

  const paraRange = findParagraphRangeByParaId(view, info.paraId);
  if (!paraRange) return false;

  const index = paraRange.text.indexOf(search);
  if (index < 0) return false;

  const replaceFrom = paraRange.from + index;
  const replaceTo = replaceFrom + search.length;

  try {
    view.dispatch(view.state.tr.insertText(newText, replaceFrom, replaceTo));
    return true;
  } catch {
    return false;
  }
}

function findParagraphRangeByParaId(
  view: import("prosemirror-view").EditorView,
  paraId: string,
): { from: number; to: number; text: string } | null {
  let found: { from: number; to: number; text: string } | null = null;

  view.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return;
    if (node.attrs?.paraId !== paraId) return;

    const blockFrom = pos + 1;
    const blockTo = pos + node.nodeSize - 1;
    found = {
      from: blockFrom,
      to: blockTo,
      text: view.state.doc.textBetween(blockFrom, blockTo, "\n", "\0"),
    };
    return false;
  });

  return found;
}

export function replaceExcelSelection(
  workbook: WorkbookInstance,
  selectedText: string,
  newText: string,
): boolean {
  const ranges = workbook.getSelection();
  if (!ranges?.length) return false;

  const range = ranges[0];
  const row = range.row?.[0];
  const column = range.column?.[0];
  if (row === undefined || column === undefined) return false;

  const currentValue = workbook.getCellValue(row, column, { type: "v" });
  const currentText = currentValue === null || currentValue === undefined ? "" : String(currentValue);

  if (!currentText) {
    workbook.setCellValue(row, column, newText);
    return true;
  }

  const index = currentText.indexOf(selectedText);
  if (index >= 0) {
    const updated =
      currentText.slice(0, index) + newText + currentText.slice(index + selectedText.length);
    workbook.setCellValue(row, column, updated);
    return true;
  }

  if (currentText.trim() === selectedText.trim()) {
    workbook.setCellValue(row, column, newText);
    return true;
  }

  workbook.setCellValue(row, column, newText);
  return true;
}
