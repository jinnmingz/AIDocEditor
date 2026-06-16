import ExcelJS from "exceljs";
import type { CellValue, RichText } from "exceljs";
import type { ExtractResult, InjectResult, TextBlock, TextBlockKind, TextBlockUpdate } from "./types";
import { createDocumentSession } from "./session-store";

type ExcelExtractStats = {
  preservedFormulas: number;
  preservedMergedCells: number;
  skippedEmpty: number;
};

function isFormulaValue(value: CellValue): value is ExcelJS.CellFormulaValue {
  return typeof value === "object" && value !== null && "formula" in value;
}

function isRichTextValue(value: CellValue): value is ExcelJS.CellRichTextValue {
  return typeof value === "object" && value !== null && "richText" in value;
}

function isHyperlinkValue(value: CellValue): value is ExcelJS.CellHyperlinkValue {
  return typeof value === "object" && value !== null && "hyperlink" in value;
}

function richTextToString(richText: RichText[]): string {
  return richText.map((item) => item.text ?? "").join("");
}

function cellValueToText(value: CellValue): { text: string; kind: TextBlockKind } | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "string") {
    return { text: value, kind: "text" };
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return { text: String(value), kind: "number" };
  }

  if (value instanceof Date) {
    return { text: value.toISOString(), kind: "text" };
  }

  if (isRichTextValue(value)) {
    const text = richTextToString(value.richText);
    return text ? { text, kind: "richText" } : null;
  }

  if (isHyperlinkValue(value)) {
    const text = value.text ?? value.hyperlink;
    return text ? { text, kind: "text" } : null;
  }

  if (isFormulaValue(value)) {
    return null;
  }

  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return { text: value.text, kind: "text" };
  }

  return null;
}

function applyTextToCell(
  cell: ExcelJS.Cell,
  text: string,
  kind: TextBlockKind | undefined,
) {
  const currentValue = cell.value;

  if (kind === "richText" && isRichTextValue(currentValue)) {
    const richText = currentValue.richText.map((item, index) =>
      index === 0 ? { ...item, text } : { ...item, text: "" },
    );

    if (richText.length === 0) {
      cell.value = text;
      return;
    }

    cell.value = { richText };
    return;
  }

  if (isHyperlinkValue(currentValue)) {
    cell.value = {
      ...currentValue,
      text,
    };
    return;
  }

  if (kind === "number") {
    const numeric = Number(text);
    cell.value = Number.isNaN(numeric) ? text : numeric;
    return;
  }

  cell.value = text;
}

function countMergedCells(sheet: ExcelJS.Worksheet): number {
  const merges = sheet.model.merges ?? [];
  return merges.length;
}

function buildCellId(sheetName: string, address: string): string {
  return `${sheetName}!${address}`;
}

function parseCellId(id: string): { sheetName: string; address: string } | null {
  const separatorIndex = id.lastIndexOf("!");
  if (separatorIndex <= 0) return null;

  return {
    sheetName: id.slice(0, separatorIndex),
    address: id.slice(separatorIndex + 1),
  };
}

export async function extractExcelBlocks(
  buffer: Buffer,
  fileName: string,
): Promise<ExtractResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

  const blocks: TextBlock[] = [];
  const stats: ExcelExtractStats = {
    preservedFormulas: 0,
    preservedMergedCells: 0,
    skippedEmpty: 0,
  };

  workbook.eachSheet((sheet) => {
    stats.preservedMergedCells += countMergedCells(sheet);

    sheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const value = cell.value;

        if (isFormulaValue(value)) {
          stats.preservedFormulas += 1;
          return;
        }

        const parsed = cellValueToText(value);
        if (!parsed || !parsed.text.trim()) {
          stats.skippedEmpty += 1;
          return;
        }

        blocks.push({
          id: buildCellId(sheet.name, cell.address),
          text: parsed.text,
          meta: {
            sheet: sheet.name,
            address: cell.address,
            kind: parsed.kind,
          },
        });
      });
    });
  });

  if (blocks.length === 0) {
    throw new Error("未能从 Excel 文档中提取可编辑文本");
  }

  const session = createDocumentSession("xlsx", buffer, fileName);

  return {
    sessionId: session.id,
    fileName,
    type: "xlsx",
    blocks,
    stats: {
      totalBlocks: blocks.length,
      preservedFormulas: stats.preservedFormulas,
      preservedMergedCells: stats.preservedMergedCells,
      skippedEmpty: stats.skippedEmpty,
    },
  };
}

export async function injectExcelBlocks(
  originalBuffer: Buffer,
  fileName: string,
  updates: TextBlockUpdate[],
  blockKinds: Map<string, TextBlockKind | undefined> = new Map(),
): Promise<InjectResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(originalBuffer as unknown as ExcelJS.Buffer);

  const updatesBySheet = new Map<string, Map<string, string>>();
  const skippedIds: string[] = [];

  for (const update of updates) {
    const parsed = parseCellId(update.id);
    if (!parsed) {
      skippedIds.push(update.id);
      continue;
    }

    if (!updatesBySheet.has(parsed.sheetName)) {
      updatesBySheet.set(parsed.sheetName, new Map());
    }

    updatesBySheet.get(parsed.sheetName)!.set(parsed.address, update.text);
  }

  let appliedCount = 0;

  for (const [sheetName, sheetUpdates] of updatesBySheet) {
    const sheet = workbook.getWorksheet(sheetName);
    if (!sheet) {
      for (const address of sheetUpdates.keys()) {
        skippedIds.push(buildCellId(sheetName, address));
      }
      continue;
    }

    for (const [address, text] of sheetUpdates) {
      const cell = sheet.getCell(address);
      if (!cell) {
        skippedIds.push(buildCellId(sheetName, address));
        continue;
      }

      if (isFormulaValue(cell.value)) {
        skippedIds.push(buildCellId(sheetName, address));
        continue;
      }

      applyTextToCell(cell, text, blockKinds.get(buildCellId(sheetName, address)));
      appliedCount += 1;
    }
  }

  const outputBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const baseName = fileName.replace(/\.xlsx$/i, "");

  return {
    buffer: outputBuffer,
    fileName: `${baseName}-polished.xlsx`,
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    appliedCount,
    skippedIds,
  };
}

export function buildExcelBlockKindMap(blocks: TextBlock[]): Map<string, TextBlockKind | undefined> {
  return new Map(blocks.map((block) => [block.id, block.meta?.kind]));
}
