import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { Sheet } from "@fortune-sheet/core";

export function extractDocxPlainText(editor: DocxEditorRef | null): string {
  const view = editor?.getEditorRef()?.getView();
  if (!view) return "";

  const size = view.state.doc.content.size;
  if (size <= 2) return "";

  return view.state.doc.textBetween(1, size - 1, "\n");
}

export type ExcelTextCell = {
  row: number;
  column: number;
  text: string;
};

export function extractExcelTextCells(sheets: Sheet[]): ExcelTextCell[] {
  const cells: ExcelTextCell[] = [];

  for (const sheet of sheets) {
    if (sheet.celldata?.length) {
      for (const cell of sheet.celldata) {
        const value = cell.v;
        const text =
          value === null || value === undefined
            ? ""
            : typeof value === "object" && value !== null && "m" in value
              ? String((value as { m?: string }).m ?? "")
              : String(value);
        if (text.trim()) {
          cells.push({ row: cell.r, column: cell.c, text });
        }
      }
      continue;
    }

    if (sheet.data?.length) {
      sheet.data.forEach((row, rowIndex) => {
        row?.forEach((cell, columnIndex) => {
          if (!cell) return;
          const value = cell.m ?? cell.v;
          const text = value === null || value === undefined ? "" : String(value);
          if (text.trim()) {
            cells.push({ row: rowIndex, column: columnIndex, text });
          }
        });
      });
    }
  }

  return cells.sort((a, b) => a.row - b.row || a.column - b.column);
}

export function extractExcelPlainText(sheets: Sheet[]): string {
  return extractExcelTextCells(sheets)
    .map((cell) => cell.text)
    .join("\n");
}

export type DocumentTextPayload =
  | { kind: "docx"; text: string }
  | { kind: "xlsx"; text: string; cells: ExcelTextCell[] };

export function extractDocumentText(params: {
  kind: "docx" | "xlsx";
  docxEditor?: DocxEditorRef | null;
  sheets?: Sheet[];
}): DocumentTextPayload | null {
  if (params.kind === "docx") {
    const text = extractDocxPlainText(params.docxEditor ?? null);
    return text.trim() ? { kind: "docx", text } : null;
  }

  const sheets = params.sheets ?? [];
  const cells = extractExcelTextCells(sheets);
  const text = cells.map((cell) => cell.text).join("\n");
  return text.trim() ? { kind: "xlsx", text, cells } : null;
}
