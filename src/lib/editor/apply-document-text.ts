import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { WorkbookInstance } from "@fortune-sheet/react";
import type { ExcelTextCell } from "@/lib/editor/extract-document-text";

export function applyDocxPlainText(editor: DocxEditorRef | null, text: string): boolean {
  const view = editor?.getEditorRef()?.getView();
  if (!view) return false;

  const size = view.state.doc.content.size;
  if (size <= 2) return false;

  try {
    view.dispatch(view.state.tr.insertText(text, 1, size - 1));
    return true;
  } catch {
    return false;
  }
}

export function applyExcelProcessedText(
  workbook: WorkbookInstance | null,
  sourceCells: ExcelTextCell[],
  processedLines: string[],
): boolean {
  if (!workbook || !sourceCells.length) return false;

  sourceCells.forEach((cell, index) => {
    const nextValue = processedLines[index];
    if (nextValue !== undefined) {
      workbook.setCellValue(cell.row, cell.column, nextValue);
    }
  });

  return true;
}

export function applyProcessedDocumentText(params: {
  kind: "docx" | "xlsx";
  processedText: string;
  outputDocx?: DocxEditorRef | null;
  outputExcel?: WorkbookInstance | null;
  sourceExcelCells?: ExcelTextCell[];
}): boolean {
  if (params.kind === "docx") {
    return applyDocxPlainText(params.outputDocx ?? null, params.processedText);
  }

  const lines = params.processedText.split("\n");
  return applyExcelProcessedText(params.outputExcel ?? null, params.sourceExcelCells ?? [], lines);
}
