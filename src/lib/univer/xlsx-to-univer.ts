import type { Fill, Font } from "exceljs";
import ExcelJS from "exceljs";
import {
  BooleanNumber,
  BorderStyleTypes,
  CellValueType,
  HorizontalAlign,
  LocaleType,
  VerticalAlign,
  WrapStrategy,
  type ICellData,
  type IObjectMatrixPrimitiveType,
  type IRange,
  type IStyleData,
  type IWorkbookData,
  type IWorksheetData,
} from "@univerjs/core";

function colLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function parseCellAddress(address: string): { row: number; col: number } {
  const match = address.match(/^([A-Z]+)(\d+)$/i);
  if (!match) {
    throw new Error(`无效的单元格地址: ${address}`);
  }

  return {
    row: Number.parseInt(match[2], 10) - 1,
    col: colLettersToIndex(match[1].toUpperCase()),
  };
}

function parseMergeRange(range: string): IRange {
  const [startRef, endRef = startRef] = range.split(":");
  const start = parseCellAddress(startRef);
  const end = parseCellAddress(endRef);

  return {
    startRow: start.row,
    startColumn: start.col,
    endRow: end.row + 1,
    endColumn: end.col + 1,
  };
}

function argbToHex(argb?: string): string | undefined {
  if (!argb) return undefined;

  const normalized = argb.replace(/^#/, "").toUpperCase();
  if (normalized.length === 8) {
    return `#${normalized.slice(2)}`;
  }
  if (normalized.length === 6) {
    return `#${normalized}`;
  }

  return undefined;
}

function mapHorizontalAlign(alignment?: Partial<ExcelJS.Alignment>): HorizontalAlign | undefined {
  switch (alignment?.horizontal) {
    case "left":
    case "fill":
    case "justify":
      return alignment.horizontal === "justify" ? HorizontalAlign.JUSTIFIED : HorizontalAlign.LEFT;
    case "center":
    case "centerContinuous":
      return HorizontalAlign.CENTER;
    case "right":
      return HorizontalAlign.RIGHT;
    case "distributed":
      return HorizontalAlign.DISTRIBUTED;
    default:
      return undefined;
  }
}

function mapVerticalAlign(alignment?: Partial<ExcelJS.Alignment>): VerticalAlign | undefined {
  switch (alignment?.vertical) {
    case "top":
      return VerticalAlign.TOP;
    case "middle":
      return VerticalAlign.MIDDLE;
    case "bottom":
      return VerticalAlign.BOTTOM;
    default:
      return undefined;
  }
}

function mapWrapStrategy(alignment?: Partial<ExcelJS.Alignment>): WrapStrategy | undefined {
  if (alignment?.wrapText) return WrapStrategy.WRAP;
  if (alignment?.shrinkToFit) return WrapStrategy.CLIP;
  return undefined;
}

function mapBorderStyle(style?: string): BorderStyleTypes {
  switch (style) {
    case "thin":
      return BorderStyleTypes.THIN;
    case "medium":
      return BorderStyleTypes.MEDIUM;
    case "thick":
      return BorderStyleTypes.THICK;
    case "dotted":
      return BorderStyleTypes.DOTTED;
    case "dashed":
      return BorderStyleTypes.DASHED;
    case "double":
      return BorderStyleTypes.DOUBLE;
    case "hair":
      return BorderStyleTypes.HAIR;
    case "dashDot":
      return BorderStyleTypes.DASH_DOT;
    case "dashDotDot":
      return BorderStyleTypes.DASH_DOT_DOT;
    case "mediumDashed":
      return BorderStyleTypes.MEDIUM_DASHED;
    case "mediumDashDot":
      return BorderStyleTypes.MEDIUM_DASH_DOT;
    case "mediumDashDotDot":
      return BorderStyleTypes.MEDIUM_DASH_DOT_DOT;
    case "slantDashDot":
      return BorderStyleTypes.SLANT_DASH_DOT;
    default:
      return BorderStyleTypes.THIN;
  }
}

function mapFontToStyle(font?: Partial<Font>): Partial<IStyleData> {
  if (!font) return {};

  const style: Partial<IStyleData> = {};

  if (font.name) style.ff = font.name;
  if (font.size) style.fs = font.size;
  if (font.bold) style.bl = BooleanNumber.TRUE;
  if (font.italic) style.it = BooleanNumber.TRUE;

  const fontColor = argbToHex(font.color?.argb);
  if (fontColor) style.cl = { rgb: fontColor };

  if (font.underline) {
    style.ul = { s: BooleanNumber.TRUE, t: 12 };
  }

  if (font.strike) {
    style.st = { s: BooleanNumber.TRUE, t: 12 };
  }

  return style;
}

function mapFillToStyle(fill?: Fill): Partial<IStyleData> {
  if (!fill || fill.type !== "pattern") return {};

  const color = argbToHex(fill.fgColor?.argb ?? fill.bgColor?.argb);
  return color ? { bg: { rgb: color } } : {};
}

function mapCellStyle(cell: ExcelJS.Cell): IStyleData | undefined {
  const style: IStyleData = {
    ...mapFontToStyle(cell.font),
    ...mapFillToStyle(cell.fill),
  };

  const alignment = cell.alignment;
  const ht = mapHorizontalAlign(alignment);
  const vt = mapVerticalAlign(alignment);
  const tb = mapWrapStrategy(alignment);

  if (ht !== undefined) style.ht = ht;
  if (vt !== undefined) style.vt = vt;
  if (tb !== undefined) style.tb = tb;

  const border = cell.border;
  if (border) {
    const bd: NonNullable<IStyleData["bd"]> = {};
    const sides = [
      ["t", border.top],
      ["r", border.right],
      ["b", border.bottom],
      ["l", border.left],
    ] as const;

    for (const [key, side] of sides) {
      if (!side?.style) continue;
      const color = argbToHex(side.color?.argb) ?? "#000000";
      bd[key] = {
        s: mapBorderStyle(side.style),
        cl: { rgb: color },
      };
    }

    if (Object.keys(bd).length > 0) {
      style.bd = bd;
    }
  }

  if (cell.numFmt) {
    style.n = { pattern: cell.numFmt };
  }

  return Object.keys(style).length > 0 ? style : undefined;
}

function mapCellValue(cell: ExcelJS.Cell): ICellData | null {
  const rawValue = cell.value;

  if (rawValue === null || rawValue === undefined) {
    return null;
  }

  const cellData: ICellData = {};
  const style = mapCellStyle(cell);
  if (style) cellData.s = style;

  if (typeof rawValue === "object" && rawValue !== null && "formula" in rawValue) {
    const formulaValue = rawValue as ExcelJS.CellFormulaValue;
    cellData.f = formulaValue.formula.startsWith("=")
      ? formulaValue.formula
      : `=${formulaValue.formula}`;

    if (formulaValue.result !== undefined && formulaValue.result !== null) {
      if (typeof formulaValue.result === "number") {
        cellData.v = formulaValue.result;
        cellData.t = CellValueType.NUMBER;
      } else if (typeof formulaValue.result === "boolean") {
        cellData.v = formulaValue.result;
        cellData.t = CellValueType.BOOLEAN;
      } else if (formulaValue.result instanceof Date) {
        cellData.v = formulaValue.result.toISOString();
        cellData.t = CellValueType.STRING;
      } else {
        cellData.v = String(formulaValue.result);
        cellData.t = CellValueType.STRING;
      }
    }

    return cellData;
  }

  if (typeof rawValue === "object" && rawValue !== null && "richText" in rawValue) {
    const text = rawValue.richText.map((item) => item.text ?? "").join("");
    if (!text) return null;
    cellData.v = text;
    cellData.t = CellValueType.STRING;
    return cellData;
  }

  if (typeof rawValue === "object" && rawValue !== null && "text" in rawValue) {
    const text = String(rawValue.text ?? "");
    if (!text) return null;
    cellData.v = text;
    cellData.t = CellValueType.STRING;
    return cellData;
  }

  if (typeof rawValue === "number") {
    cellData.v = rawValue;
    cellData.t = CellValueType.NUMBER;
    return cellData;
  }

  if (typeof rawValue === "boolean") {
    cellData.v = rawValue;
    cellData.t = CellValueType.BOOLEAN;
    return cellData;
  }

  if (rawValue instanceof Date) {
    cellData.v = rawValue.toISOString();
    cellData.t = CellValueType.STRING;
    return cellData;
  }

  const text = String(rawValue);
  if (!text) return null;

  cellData.v = text;
  cellData.t = CellValueType.STRING;
  return cellData;
}

function buildWorksheetData(sheet: ExcelJS.Worksheet, sheetIndex: number): IWorksheetData {
  const cellData: IObjectMatrixPrimitiveType<ICellData> = {};

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const mapped = mapCellValue(cell);
      if (!mapped) return;

      const rowIndex = rowNumber - 1;
      const colIndex = colNumber - 1;

      if (!cellData[rowIndex]) {
        cellData[rowIndex] = {};
      }

      cellData[rowIndex]![colIndex] = mapped;
    });
  });

  const mergeData: IRange[] = (sheet.model.merges ?? []).map(parseMergeRange);

  const rowData: IWorksheetData["rowData"] = {};
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (row.height) {
      rowData[rowNumber - 1] = { h: row.height };
    }
  });

  const columnData: IWorksheetData["columnData"] = {};
  for (let col = 1; col <= sheet.columnCount; col += 1) {
    const column = sheet.getColumn(col);
    if (column.width) {
      columnData[col - 1] = { w: Math.round(column.width * 7) };
    }
  }

  const rowCount = Math.max(sheet.rowCount, 100);
  const columnCount = Math.max(sheet.columnCount, 26);

  return {
    id: `sheet-${sheetIndex}`,
    name: sheet.name,
    tabColor: "",
    hidden: BooleanNumber.FALSE,
    freeze: { xSplit: 0, ySplit: 0, startRow: 0, startColumn: 0 },
    rowCount,
    columnCount,
    zoomRatio: 1,
    scrollTop: 0,
    scrollLeft: 0,
    defaultColumnWidth: 88,
    defaultRowHeight: 24,
    mergeData,
    cellData,
    rowData,
    columnData,
    rowHeader: { width: 46 },
    columnHeader: { height: 20 },
    showGridlines: BooleanNumber.TRUE,
    rightToLeft: BooleanNumber.FALSE,
  };
}

export async function parseXlsxToWorkbookData(file: File): Promise<IWorkbookData> {
  const workbook = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  await workbook.xlsx.load(buffer);

  const sheetOrder: string[] = [];
  const sheets: IWorkbookData["sheets"] = {};

  workbook.eachSheet((sheet, index) => {
    const sheetId = `sheet-${index}`;
    sheetOrder.push(sheetId);
    sheets[sheetId] = buildWorksheetData(sheet, index);
  });

  if (sheetOrder.length === 0) {
    throw new Error("Excel 文件中没有可读取的工作表");
  }

  return {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.xlsx$/i, ""),
    appVersion: "0.1.0",
    locale: LocaleType.ZH_CN,
    styles: {},
    sheetOrder,
    sheets,
  };
}
