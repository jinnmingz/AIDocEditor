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
    normalized.slice(0, 120),
    normalized.slice(0, 60),
    normalized.slice(0, 30),
  ];

  return [...new Set(queries.filter((query) => query.length >= 4))];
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
