import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import type { EditorView } from "prosemirror-view";
import type { TextNodeMap, WordTextNode } from "@/lib/editor/text-node-map";

export type PageParagraph = {
  paraId: string;
  text: string;
  styleId?: string;
};

export type ParagraphTextRange = {
  paraId: string;
  from: number;
  to: number;
  text: string;
};

export type InjectParagraphItem = {
  key: string;
  paraId: string;
  originalText: string;
  newText: string;
};

export function normalizeNodeText(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function buildSearchQueries(text: string): string[] {
  const normalized = text.replace(/\u00a0/g, " ").trim();
  const queries = [
    normalized,
    normalized.replace(/\s+/g, " "),
    normalized.replace(/\n+/g, ""),
    normalized.replace(/\n+/g, " "),
    normalized.slice(0, 120),
    normalized.slice(0, 60),
    normalized.slice(0, 30),
  ];

  return [...new Set(queries.filter((query) => query.length >= 4))];
}

export function buildLocalSearchQueries(searchText: string): string[] {
  const normalized = searchText.replace(/\u00a0/g, " ").trim();
  const queries = [
    searchText,
    normalized,
    normalized.replace(/\s+/g, " "),
    normalized.replace(/\n+/g, ""),
    normalized.replace(/\n+/g, " "),
    normalized.slice(0, 160),
    normalized.slice(0, 120),
    normalized.slice(0, 60),
    normalized.slice(0, 30),
  ];

  return [...new Set(queries.filter((query) => query.length >= 2))];
}

/** 选区替换专用：禁止短前缀匹配，避免表格/多行选区只替换一部分造成叠字 */
export function buildExactSearchQueries(searchText: string): string[] {
  const normalized = searchText.replace(/\u00a0/g, " ").trim();
  const queries = [
    searchText,
    normalized,
    normalized.replace(/\s+/g, " "),
    normalized.replace(/\n+/g, "\n"),
  ];

  return [...new Set(queries.filter((query) => query.length >= 2))];
}

function normalizeForCompare(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export function textsRoughlyMatch(left: string, right: string): boolean {
  if (left === right) return true;
  return normalizeForCompare(left) === normalizeForCompare(right);
}

type ViewTextIndex = {
  flatText: string;
  charStarts: number[];
  charEnds: number[];
};

function buildViewTextIndex(view: EditorView): ViewTextIndex {
  let flatText = "";
  const charStarts: number[] = [];
  const charEnds: number[] = [];
  let pendingBlockSep = false;

  view.state.doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (flatText.length > 0) {
        pendingBlockSep = true;
      }
      return;
    }

    if (!node.isText || !node.text) return;

    if (pendingBlockSep) {
      flatText += "\n";
      charStarts.push(-1);
      charEnds.push(-1);
      pendingBlockSep = false;
    }

    for (let i = 0; i < node.text.length; i += 1) {
      flatText += node.text[i];
      charStarts.push(pos + i);
      charEnds.push(pos + i);
    }
  });

  return { flatText, charStarts, charEnds };
}

function mapFlatSpanToPmRange(
  index: ViewTextIndex,
  start: number,
  length: number,
): { from: number; to: number } | null {
  const end = start + length - 1;
  if (start < 0 || end >= index.charStarts.length) return null;

  let from = -1;
  let to = -1;

  for (let i = start; i <= end; i += 1) {
    const startPos = index.charStarts[i];
    const endPos = index.charEnds[i];
    if (startPos < 0 || endPos < 0) return null;
    if (from < 0) from = startPos;
    to = endPos;
  }

  if (from < 0 || to < from) return null;
  return { from, to: to + 1 };
}

function collectFlatTextMatches(
  flatText: string,
  posMap: number[],
  searchText: string,
): Array<{ from: number; to: number }> {
  const matches: Array<{ from: number; to: number }> = [];
  const seen = new Set<string>();

  for (const query of buildExactSearchQueries(searchText)) {
    let start = 0;
    while (start <= flatText.length) {
      const index = flatText.indexOf(query, start);
      if (index < 0) break;

      const endIndex = index + query.length - 1;
      if (endIndex < posMap.length) {
        const from = posMap[index];
        const to = posMap[endIndex] + 1;
        const key = `${from}:${to}`;
        if (!seen.has(key)) {
          seen.add(key);
          matches.push({ from, to });
        }
      }

      start = index + 1;
    }
  }

  return matches;
}

function pickClosestPmRange(
  matches: Array<{ from: number; to: number }>,
  hintFrom?: number,
): { from: number; to: number } | null {
  if (!matches.length) return null;
  if (hintFrom === undefined) return matches[0];

  return matches.reduce((best, current) =>
    Math.abs(current.from - hintFrom) < Math.abs(best.from - hintFrom) ? current : best,
  );
}

/**
 * 在整个文档中精确查找选区（支持跨段落/表格单元格内多行）。
 * 若有 hintFrom，优先选取离原选区最近的匹配，避免 indexOf 命中重复文本。
 */
export function findExactTextRangeInView(
  view: EditorView,
  searchText: string,
  hintFrom?: number,
): { from: number; to: number } | null {
  const index = buildViewTextIndex(view);
  const matches: Array<{ from: number; to: number }> = [];

  for (const query of buildExactSearchQueries(searchText)) {
    let start = 0;
    while (start <= index.flatText.length) {
      const foundAt = index.flatText.indexOf(query, start);
      if (foundAt < 0) break;

      const range = mapFlatSpanToPmRange(index, foundAt, query.length);
      if (range) {
        const key = `${range.from}:${range.to}`;
        if (!matches.some((item) => `${item.from}:${item.to}` === key)) {
          matches.push(range);
        }
      }

      start = foundAt + 1;
    }
  }

  return pickClosestPmRange(matches, hintFrom);
}

export function findParagraphPage(editor: DocxEditorRef | null, paraId: string): number | null {
  if (!editor) return null;

  const totalPages = editor.getTotalPages() || 0;
  for (let page = 1; page <= totalPages; page += 1) {
    const content = editor.getPageContent(page);
    if (content?.paragraphs?.some((paragraph) => paragraph.paraId === paraId)) {
      return page;
    }
  }

  return null;
}

export function findParagraphByPageContent(
  editor: DocxEditorRef | null,
  paraId: string,
): PageParagraph | null {
  if (!editor) return null;

  const totalPages = editor.getTotalPages() || 0;
  for (let page = 1; page <= totalPages; page += 1) {
    const content = editor.getPageContent(page);
    if (!content?.paragraphs?.length) continue;

    const paragraph = content.paragraphs.find((item) => item.paraId === paraId);
    if (paragraph) {
      return paragraph;
    }
  }

  return null;
}

export function collectParagraphsFromEditor(editor: DocxEditorRef | null): PageParagraph[] {
  if (!editor) return [];

  const seen = new Set<string>();
  const paragraphs: PageParagraph[] = [];
  const totalPages = editor.getTotalPages() || 0;

  for (let page = 1; page <= totalPages; page += 1) {
    const content = editor.getPageContent(page);
    if (!content?.paragraphs?.length) continue;

    for (const paragraph of content.paragraphs) {
      if (!paragraph.paraId || seen.has(paragraph.paraId)) continue;
      if (!normalizeNodeText(paragraph.text)) continue;

      seen.add(paragraph.paraId);
      paragraphs.push(paragraph);
    }
  }

  return paragraphs;
}

export async function materializeAllPages(editor: DocxEditorRef | null): Promise<number> {
  if (!editor) return 0;

  const totalPages = editor.getTotalPages() || 0;
  if (totalPages <= 0) return 0;

  for (let page = 1; page <= totalPages; page += 1) {
    editor.scrollToPage(page);
    await new Promise((resolve) => setTimeout(resolve, 80));
  }

  editor.scrollToPage(1);
  await new Promise((resolve) => setTimeout(resolve, 150));

  return totalPages;
}

export function findParagraphRangeByParaId(
  view: EditorView,
  paraId: string,
): ParagraphTextRange | null {
  let found: ParagraphTextRange | null = null;

  view.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return;
    if (node.attrs?.paraId !== paraId) return;

    const blockFrom = pos + 1;
    const blockTo = pos + node.nodeSize - 1;
    const textSpans: Array<{ from: number; to: number }> = [];

    view.state.doc.nodesBetween(blockFrom, blockTo, (child, childPos) => {
      if (child.isText) {
        textSpans.push({ from: childPos, to: childPos + child.nodeSize });
      }
    });

    if (textSpans.length > 0) {
      found = {
        paraId,
        from: textSpans[0].from,
        to: textSpans[textSpans.length - 1].to,
        text: view.state.doc.textBetween(textSpans[0].from, textSpans[textSpans.length - 1].to, "\n", "\0"),
      };
      return false;
    }

    found = {
      paraId,
      from: blockFrom,
      to: blockTo,
      text: view.state.doc.textBetween(blockFrom, blockTo, "\n", "\0"),
    };
    return false;
  });

  return found;
}

/**
 * 在指定段落内定位 searchText 的 ProseMirror 坐标（跨多个 text run 精确映射）。
 */
export function findTextPositionsInParagraph(
  view: EditorView,
  paraId: string,
  searchText: string,
  hintFrom?: number,
): { from: number; to: number } | null {
  let blockFrom = -1;
  let blockTo = -1;

  view.state.doc.descendants((node, pos) => {
    if (blockFrom >= 0) return false;
    if (!node.isTextblock) return;
    if (node.attrs?.paraId !== paraId) return;

    blockFrom = pos + 1;
    blockTo = pos + node.nodeSize - 1;
    return false;
  });

  if (blockFrom < 0) return null;

  let flatText = "";
  const posMap: number[] = [];

  view.state.doc.nodesBetween(blockFrom, blockTo, (node, pos) => {
    if (!node.isText || !node.text) return;
    for (let i = 0; i < node.text.length; i += 1) {
      flatText += node.text[i];
      posMap.push(pos + i);
    }
  });

  if (!flatText || posMap.length === 0) return null;

  return pickClosestPmRange(collectFlatTextMatches(flatText, posMap, searchText), hintFrom);
}

export function directReplaceInView(
  view: EditorView,
  from: number,
  to: number,
  newText: string,
): boolean {
  const docSize = view.state.doc.content.size;
  if (from < 0 || to < from || to > docSize) return false;

  try {
    const tr = view.state.tr.insertText(newText, from, to);
    view.dispatch(tr);

    const replaced = view.state.doc.textBetween(from, from + newText.length, "\n", "\0");
    return textsRoughlyMatch(replaced, newText);
  } catch {
    return false;
  }
}

/** 局部替换后通过 save→reload 刷新分页渲染层，避免叠字/选区残留 */
export async function refreshDocxEditorAfterLocalEdit(editor: DocxEditorRef | null): Promise<boolean> {
  if (!editor) return false;

  const buffer = await editor.save();
  if (!buffer) return false;

  await editor.loadDocumentBuffer(buffer);
  await materializeAllPages(editor);
  return true;
}

/** 行内选区替换时避免 AI 输出换行导致段落错位/叠行 */
export function sanitizeInlineReplaceText(newText: string, originalSelected: string): string {
  const normalized = newText.replace(/\r\n/g, "\n");
  if (originalSelected.includes("\n")) {
    return normalized;
  }
  return normalized.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
}

function tryPmReplace(editor: DocxEditorRef, paraId: string, newText: string): boolean {
  const view = editor.getEditorRef()?.getView();
  if (!view) return false;

  const range = findParagraphRangeByParaId(view, paraId);
  if (!range) return false;

  try {
    const tr =
      range.from >= range.to
        ? view.state.tr.insertText(newText, range.from, range.from)
        : view.state.tr.insertText(newText, range.from, range.to);
    view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

function injectSingleParagraph(
  targetEditor: DocxEditorRef,
  sourceEditor: DocxEditorRef | null,
  item: InjectParagraphItem,
): boolean {
  if (normalizeNodeText(item.originalText) === normalizeNodeText(item.newText)) {
    return true;
  }

  if (tryPmReplace(targetEditor, item.paraId, item.newText)) {
    return true;
  }

  for (const query of buildSearchQueries(item.originalText)) {
    const matches = targetEditor.findInDocument(query, { limit: 10 });
    for (const match of matches) {
      if (tryPmReplace(targetEditor, match.paraId, item.newText)) {
        return true;
      }
    }
  }

  if (sourceEditor) {
    const sourcePara = findParagraphByPageContent(sourceEditor, item.paraId);
    if (sourcePara?.text) {
      const matches = targetEditor.findInDocument(sourcePara.text, { limit: 10 });
      for (const match of matches) {
        if (tryPmReplace(targetEditor, match.paraId, item.newText)) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * 多策略注入：paraId 直写 → 原文搜索定位 → 源文档对照（均为直接替换，非修订注释）
 */
export function injectParagraphsViaEditorApi(
  targetEditor: DocxEditorRef | null,
  items: InjectParagraphItem[],
  sourceEditor?: DocxEditorRef | null,
): { applied: number; failed: string[]; skipped: number } {
  if (!targetEditor) {
    return { applied: 0, failed: ["编辑器未就绪"], skipped: 0 };
  }

  let applied = 0;
  let skipped = 0;
  const failed: string[] = [];

  for (const item of items) {
    if (normalizeNodeText(item.originalText) === normalizeNodeText(item.newText)) {
      skipped += 1;
      continue;
    }

    if (injectSingleParagraph(targetEditor, sourceEditor ?? null, item)) {
      applied += 1;
    } else {
      failed.push(item.key);
    }
  }

  return { applied, failed, skipped };
}

export type ParagraphSyncResult = {
  found: number;
  total: number;
  outputCount: number;
  ready: boolean;
};

export async function syncOutputEditorParagraphs(
  outputEditor: DocxEditorRef | null,
  sourceEditor: DocxEditorRef | null,
  options?: { timeoutMs?: number; minRatio?: number },
): Promise<ParagraphSyncResult> {
  const timeoutMs = options?.timeoutMs ?? 90_000;
  const minRatio = options?.minRatio ?? 0.65;

  const sourceParagraphs = collectParagraphsFromEditor(sourceEditor);
  const total = sourceParagraphs.length;
  const paraIds = sourceParagraphs.map((paragraph) => paragraph.paraId);

  if (!total) {
    throw new Error("源文档未提取到可处理段落");
  }

  const deadline = Date.now() + timeoutMs;
  let lastFound = 0;
  let stableRounds = 0;

  while (Date.now() < deadline) {
    await materializeAllPages(outputEditor);

    const found = paraIds.filter((paraId) => findParagraphByPageContent(outputEditor, paraId)).length;
    const outputCount = collectParagraphsFromEditor(outputEditor).length;
    const ratio = found / total;

    if (ratio >= minRatio || outputCount >= total * minRatio) {
      return { found, total, outputCount, ready: true };
    }

    if (found === lastFound && found > 0) {
      stableRounds += 1;
      if (stableRounds >= 4) {
        return { found, total, outputCount, ready: found >= Math.max(3, total * 0.4) };
      }
    } else {
      stableRounds = 0;
      lastFound = found;
    }

    await new Promise((resolve) => setTimeout(resolve, 350));
  }

  await materializeAllPages(outputEditor);
  const found = paraIds.filter((paraId) => findParagraphByPageContent(outputEditor, paraId)).length;
  const outputCount = collectParagraphsFromEditor(outputEditor).length;

  if (found === 0) {
    throw new Error(`文档段落加载不完整（0/${total}），请稍后重试`);
  }

  return {
    found,
    total,
    outputCount,
    ready: found >= total * 0.4,
  };
}

export async function resetOutputEditorFromSource(
  outputEditor: DocxEditorRef | null,
  sourceFile: File,
): Promise<void> {
  if (!outputEditor) {
    throw new Error("输出编辑器未就绪");
  }

  const buffer = await sourceFile.arrayBuffer();
  await outputEditor.loadDocumentBuffer(buffer);
}

export async function waitForDocxEditorDocumentReady(
  editor: DocxEditorRef | null,
  timeoutMs = 45_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const totalPages = editor?.getTotalPages() ?? 0;
    if (totalPages > 0 && editor?.getPageContent(1)?.paragraphs?.length) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  throw new Error("处理后文档渲染超时，请稍后重试");
}

function buildInjectItems(registry: WordTextNode[], translatedMap: TextNodeMap): InjectParagraphItem[] {
  return registry
    .filter((entry) => translatedMap[entry.key] !== undefined)
    .map((entry) => ({
      key: entry.key,
      paraId: entry.paraId,
      originalText: entry.text,
      newText: translatedMap[entry.key],
    }));
}

/**
 * 优先在源文档注入并同步 buffer；输出端直注作为补充。
 */
export async function injectDocxWithSourceFallback(params: {
  sourceEditor: DocxEditorRef | null;
  outputEditor: DocxEditorRef | null;
  sourceFile: File;
  registry: WordTextNode[];
  translatedMap: TextNodeMap;
}): Promise<{ applied: number; failed: string[]; skipped: number; method: "output" | "source-sync" }> {
  const items = buildInjectItems(params.registry, params.translatedMap);

  await materializeAllPages(params.sourceEditor);
  await materializeAllPages(params.outputEditor);

  if (params.sourceEditor && params.outputEditor) {
    const originalBuffer = await params.sourceFile.arrayBuffer();
    await materializeAllPages(params.sourceEditor);

    const sourceResult = injectParagraphsViaEditorApi(
      params.sourceEditor,
      items,
      params.sourceEditor,
    );

    if (sourceResult.applied > 0) {
      const processedBuffer = await params.sourceEditor.save();
      if (processedBuffer) {
        await params.outputEditor.loadDocumentBuffer(processedBuffer);
        await params.sourceEditor.loadDocumentBuffer(originalBuffer);
        await materializeAllPages(params.outputEditor);

        return {
          applied: sourceResult.applied,
          failed: sourceResult.failed,
          skipped: sourceResult.skipped,
          method: "source-sync",
        };
      }

      await params.sourceEditor.loadDocumentBuffer(originalBuffer);
    }
  }

  const outputResult = injectParagraphsViaEditorApi(
    params.outputEditor,
    items,
    params.sourceEditor,
  );

  return { ...outputResult, method: "output" };
}
