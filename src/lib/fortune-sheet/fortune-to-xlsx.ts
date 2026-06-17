import ExcelJS from "exceljs";
import type { Sheet } from "@fortune-sheet/core";

function readCellValue(v: unknown): string | number | boolean | Date | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && v !== null) {
    if ("v" in v) {
      const inner = (v as { v: unknown }).v;
      if (inner === null || inner === undefined || inner === "") return null;
      if (typeof inner === "string" || typeof inner === "number" || typeof inner === "boolean") {
        return inner;
      }
      if (inner instanceof Date) return inner;
      return String(inner);
    }
    if ("m" in v) {
      const text = String((v as { m?: string }).m ?? "").trim();
      return text || null;
    }
  }
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  return String(v);
}

export async function exportFortuneSheetsToXlsxFile(
  sheets: Sheet[],
  fileName: string,
): Promise<File> {
  const workbook = new ExcelJS.Workbook();

  for (const sheet of sheets) {
    const worksheet = workbook.addWorksheet(sheet.name ?? "Sheet1");

    if (sheet.celldata?.length) {
      for (const cell of sheet.celldata) {
        const value = readCellValue(cell.v);
        if (value !== null) {
          worksheet.getCell(cell.r + 1, cell.c + 1).value = value;
        }
      }
      continue;
    }

    sheet.data?.forEach((row, rowIndex) => {
      row?.forEach((cell, columnIndex) => {
        if (!cell) return;
        const value = readCellValue(cell.v ?? cell.m);
        if (value !== null) {
          worksheet.getCell(rowIndex + 1, columnIndex + 1).value = value;
        }
      });
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new File([buffer], fileName, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    lastModified: Date.now(),
  });
}
