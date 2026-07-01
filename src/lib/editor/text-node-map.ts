import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import {
  collectParagraphsFromEditor,
  injectDocxWithSourceFallback,
  injectParagraphsViaEditorApi,
} from "@/lib/editor/docx-paragraph-inject";

export type WordTextNode = {
  key: string;
  kind: "word";
  paraId: string;
  text: string;
};

export type ExcelTextNode = {
  key: string;
  kind: "excel";
  row: number;
  column: number;
  sheetIndex: number;
  text: string;
};

export type WordXmlTextNode = {
  key: string;
  kind: "word-xml";
  blockId: string;
  text: string;
};

export type TextNodeEntry = WordTextNode | ExcelTextNode | WordXmlTextNode;

export type TextNodeMap = Record<string, string>;

export type ExtractedTextNodes = {
  nodes: TextNodeEntry[];
  map: TextNodeMap;
};

function isMeaningfulText(text: string): boolean {
  return text.replace(/\u00a0/g, " ").trim().length > 0;
}

function makeNodeKey(index: number): string {
  return `node_${index}`;
}

/**
 * 从 Word 编辑器提取所有含文本段落（按 paraId 去重）。
 * 统一使用 getPageContent，与注入路径保持一致（兼容表格单元格）。
 */
export function extractDocxTextNodes(editor: DocxEditorRef | null): ExtractedTextNodes {
  if (!editor) {
    return { nodes: [], map: {} };
  }

  const paragraphs = collectParagraphsFromEditor(editor);
  const nodes: WordTextNode[] = paragraphs.map((paragraph, index) => ({
    key: makeNodeKey(index + 1),
    kind: "word" as const,
    paraId: paragraph.paraId,
    text: paragraph.text.replace(/\u00a0/g, " "),
  }));

  const map = Object.fromEntries(nodes.map((node) => [node.key, node.text]));
  return { nodes, map };
}

export type ExcelSheetLike = {
  name?: string;
  celldata?: Array<{ r: number; c: number; v?: unknown }>;
  data?: Array<Array<{ m?: unknown; v?: unknown } | null | undefined> | null | undefined>;
};

function readCellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && value !== null && "m" in value) {
    return String((value as { m?: string }).m ?? "");
  }
  return String(value);
}

/**
 * 从 Excel 表格提取所有含文本单元格（跳过空单元格）。
 */
export function extractExcelTextNodes(sheets: ExcelSheetLike[]): ExtractedTextNodes {
  const nodes: ExcelTextNode[] = [];

  sheets.forEach((sheet, sheetIndex) => {
    if (sheet.celldata?.length) {
      const sorted = [...sheet.celldata].sort((a, b) => a.r - b.r || a.c - b.c);
      for (const cell of sorted) {
        const text = readCellText(cell.v).trim();
        if (!isMeaningfulText(text)) continue;

        const key = makeNodeKey(nodes.length + 1);
        nodes.push({
          key,
          kind: "excel",
          row: cell.r,
          column: cell.c,
          sheetIndex,
          text,
        });
      }
      return;
    }

    sheet.data?.forEach((row, rowIndex) => {
      row?.forEach((cell, columnIndex) => {
        if (!cell) return;
        const text = readCellText(cell.m ?? cell.v).trim();
        if (!isMeaningfulText(text)) return;

        const key = makeNodeKey(nodes.length + 1);
        nodes.push({
          key,
          kind: "excel",
          row: rowIndex,
          column: columnIndex,
          sheetIndex,
          text,
        });
      });
    });
  });

  const map = Object.fromEntries(nodes.map((node) => [node.key, node.text]));
  return { nodes, map };
}

export function buildTextNodeMap(nodes: TextNodeEntry[]): TextNodeMap {
  return Object.fromEntries(nodes.map((node) => [node.key, node.text]));
}

/**
 * 将 AI 返回的 JSON 精准注入 Word 输出编辑器。
 */
export function injectDocxTextNodes(
  editor: DocxEditorRef | null,
  registry: TextNodeEntry[],
  translatedMap: TextNodeMap,
  sourceEditor?: DocxEditorRef | null,
): { applied: number; failed: string[]; skipped: number } {
  const items = registry
    .filter((entry): entry is WordTextNode => entry.kind === "word")
    .filter((entry) => translatedMap[entry.key] !== undefined)
    .map((entry) => ({
      key: entry.key,
      paraId: entry.paraId,
      originalText: entry.text,
      newText: translatedMap[entry.key],
    }));

  return injectParagraphsViaEditorApi(editor, items, sourceEditor ?? null);
}

export async function injectDocxTranslatedNodes(params: {
  sourceEditor: DocxEditorRef | null;
  outputEditor: DocxEditorRef | null;
  sourceFile: File;
  registry: TextNodeEntry[];
  translatedMap: TextNodeMap;
}): Promise<{ applied: number; failed: string[]; skipped: number; method?: string }> {
  const wordNodes = params.registry.filter((entry): entry is WordTextNode => entry.kind === "word");

  return injectDocxWithSourceFallback({
    sourceEditor: params.sourceEditor,
    outputEditor: params.outputEditor,
    sourceFile: params.sourceFile,
    registry: wordNodes,
    translatedMap: params.translatedMap,
  });
}

/**
 * 将 AI 返回的 JSON 精准注入 Excel 输出编辑器（仅 setCellValue）。
 */
export function injectExcelTextNodes(
  workbook: import("@fortune-sheet/react").WorkbookInstance | null,
  registry: TextNodeEntry[],
  translatedMap: TextNodeMap,
): { applied: number; failed: string[] } {
  if (!workbook) {
    return { applied: 0, failed: ["表格未就绪"] };
  }

  let applied = 0;
  const failed: string[] = [];

  for (const entry of registry) {
    if (entry.kind !== "excel") continue;

    const newText = translatedMap[entry.key];
    if (newText === undefined || newText === entry.text) continue;

    try {
      workbook.setCellValue(entry.row, entry.column, newText);
      applied += 1;
    } catch {
      failed.push(entry.key);
    }
  }

  return { applied, failed };
}

export function injectTranslatedNodes(params: {
  kind: "docx" | "xlsx";
  registry: TextNodeEntry[];
  translatedMap: TextNodeMap;
  outputDocx?: DocxEditorRef | null;
  outputExcel?: import("@fortune-sheet/react").WorkbookInstance | null;
}): { applied: number; failed: string[]; skipped?: number } {
  if (params.kind === "docx") {
    return injectDocxTextNodes(params.outputDocx ?? null, params.registry, params.translatedMap);
  }
  const excelResult = injectExcelTextNodes(params.outputExcel ?? null, params.registry, params.translatedMap);
  return { ...excelResult, skipped: 0 };
}

function extractJsonObjectText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    return fenced[1].trim();
  }

  const start = trimmed.indexOf("{");
  if (start < 0) {
    return trimmed;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < trimmed.length; index += 1) {
    const char = trimmed[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return trimmed.slice(start, index + 1);
      }
    }
  }

  return trimmed.slice(start);
}

/**
 * 解析模型返回的 JSON（容忍 markdown 代码块包裹与前后说明文字）。
 */
export function parseTranslatedNodeMap(raw: string, expectedKeys: string[]): TextNodeMap {
  const jsonText = extractJsonObjectText(raw);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonText) as Record<string, unknown>;
  } catch (error) {
    const hint = error instanceof Error ? error.message : "未知解析错误";
    throw new Error(`模型返回的 JSON 无法解析（${hint}）`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("模型返回的不是有效 JSON 对象");
  }

  const result: TextNodeMap = {};
  for (const key of expectedKeys) {
    const value = parsed[key];
    if (typeof value !== "string") {
      throw new Error(`模型返回缺少或类型错误的 key: ${key}`);
    }
    result[key] = value;
  }

  return result;
}

/**
 * Mock：保持 key 不变，仅处理 value。
 */
export function mockTranslateNodeMap(map: TextNodeMap, action: "translate" | "polish"): TextNodeMap {
  const result: TextNodeMap = {};
  for (const [key, value] of Object.entries(map)) {
    result[key] =
      action === "translate" ? `[译] ${value}` : value.replace(/\s+/g, " ").trim();
  }
  return result;
}
