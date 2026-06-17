import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import {
  extractDocxNodesFromFile,
  injectDocxNodesViaXml,
} from "@/lib/document/docx-client-pipeline";
import type { DocxXmlTextNode } from "@/lib/document/docx-client-pipeline";
import {
  findParagraphByPageContent,
  normalizeNodeText,
  textsRoughlyMatch,
} from "@/lib/editor/docx-paragraph-inject";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type LocalWordAnchor = {
  selectedText: string;
  paraId?: string;
};

export type LocalWordReplaceResult = {
  ok: boolean;
  buffer?: ArrayBuffer;
};

type BlockSpan = {
  start: number;
  end: number;
  combined: string;
};

function normalizeSpanText(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
}

function replaceOnceInText(source: string, target: string, replacement: string): string | null {
  const index = source.indexOf(target);
  if (index < 0) return null;
  return source.slice(0, index) + replacement + source.slice(index + target.length);
}

function replaceNormalizedOnce(source: string, target: string, replacement: string): string | null {
  if (source.includes(target)) {
    return replaceOnceInText(source, target, replacement);
  }

  const normalizedTarget = normalizeSpanText(target);
  if (!normalizedTarget) return null;

  const pattern = normalizedTarget
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+");
  const match = source.match(new RegExp(pattern));
  if (!match || match.index === undefined) return null;

  return source.slice(0, match.index) + replacement + source.slice(match.index + match[0].length);
}

function blockContainsSelection(blockText: string, selectedText: string): boolean {
  if (blockText.includes(selectedText)) return true;
  return replaceNormalizedOnce(blockText, selectedText, selectedText) !== null;
}

function combinedContainsSelection(combined: string, selectedText: string): boolean {
  if (normalizeSpanText(combined) === normalizeSpanText(selectedText)) return true;
  if (blockContainsSelection(combined, selectedText)) return true;
  return textsRoughlyMatch(combined, selectedText);
}

function buildCombinedText(nodes: DocxXmlTextNode[], start: number, end: number): string {
  return nodes
    .slice(start, end + 1)
    .map((node) => node.text)
    .join("\n");
}

function scoreBlockCandidate(blockText: string, paraText?: string, selectedText?: string): number {
  let score = 0;
  if (paraText && textsRoughlyMatch(blockText, paraText)) {
    score += 100;
  } else if (paraText && normalizeNodeText(blockText) === normalizeNodeText(paraText)) {
    score += 80;
  }

  if (selectedText && blockContainsSelection(blockText, selectedText)) {
    score += 30;
  }

  return score;
}

function findSingleTargetBlock(
  nodes: DocxXmlTextNode[],
  anchor: LocalWordAnchor,
  paraText?: string,
): DocxXmlTextNode | undefined {
  if (paraText) {
    const exact = nodes.find((node) => textsRoughlyMatch(node.text, paraText));
    if (exact && blockContainsSelection(exact.text, anchor.selectedText)) {
      return exact;
    }
  }

  const candidates = nodes.filter((node) => blockContainsSelection(node.text, anchor.selectedText));
  if (!candidates.length) return undefined;
  if (candidates.length === 1) return candidates[0];

  return candidates.reduce((best, current) =>
    scoreBlockCandidate(current.text, paraText, anchor.selectedText) >
    scoreBlockCandidate(best.text, paraText, anchor.selectedText)
      ? current
      : best,
  );
}

/** 表格单元格等场景：选区常跨多个 w:p，需按连续块拼接后再匹配 */
function findMatchingBlockSpan(
  nodes: DocxXmlTextNode[],
  selectedText: string,
  paraText?: string,
): BlockSpan | null {
  const normalizedSelection = normalizeSpanText(selectedText);
  if (!normalizedSelection) return null;

  let best: BlockSpan | null = null;
  let bestScore = -1;

  for (let start = 0; start < nodes.length; start += 1) {
    for (let end = start; end < nodes.length; end += 1) {
      const combined = buildCombinedText(nodes, start, end);
      if (!combinedContainsSelection(combined, selectedText)) continue;

      let score = 100 - (end - start);
      if (textsRoughlyMatch(combined, selectedText)) score += 80;
      if (normalizeSpanText(combined) === normalizedSelection) score += 40;

      if (paraText) {
        for (let index = start; index <= end; index += 1) {
          if (textsRoughlyMatch(nodes[index].text, paraText)) {
            score += 120;
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        best = { start, end, combined };
      }
    }
  }

  return best;
}

function buildUpdatedBlockText(blockText: string, selectedText: string, sanitized: string): string | null {
  if (textsRoughlyMatch(blockText, selectedText)) {
    return sanitized;
  }

  return (
    replaceOnceInText(blockText, selectedText, sanitized) ??
    replaceNormalizedOnce(blockText, selectedText, sanitized)
  );
}

function distributeTextToBlocks(
  nodes: DocxXmlTextNode[],
  span: BlockSpan,
  text: string,
): Record<string, string> {
  const blockCount = span.end - span.start + 1;
  const parts = text.includes("\n") ? text.split("\n") : null;
  const updates: Record<string, string> = {};

  if (parts && parts.length === blockCount) {
    for (let offset = 0; offset < blockCount; offset += 1) {
      const node = nodes[span.start + offset];
      updates[node.key] = parts[offset];
    }
    return updates;
  }

  updates[nodes[span.start].key] = text;
  for (let index = span.start + 1; index <= span.end; index += 1) {
    updates[nodes[index].key] = "";
  }

  return updates;
}

function buildSpanUpdates(
  nodes: DocxXmlTextNode[],
  span: BlockSpan,
  selectedText: string,
  sanitized: string,
): Record<string, string> {
  const updatedCombined =
    textsRoughlyMatch(span.combined, selectedText)
      ? sanitized
      : buildUpdatedBlockText(span.combined, selectedText, sanitized);

  if (!updatedCombined) return {};

  const updates = distributeTextToBlocks(nodes, span, updatedCombined);
  const filtered: Record<string, string> = {};

  for (const [key, value] of Object.entries(updates)) {
    const node = nodes.find((item) => item.key === key);
    if (node && !textsRoughlyMatch(node.text, value)) {
      filtered[key] = value;
    }
  }

  return filtered;
}

function buildSingleBlockUpdate(
  node: DocxXmlTextNode,
  selectedText: string,
  sanitized: string,
): Record<string, string> {
  const updatedText = buildUpdatedBlockText(node.text, selectedText, sanitized);
  if (!updatedText || textsRoughlyMatch(updatedText, node.text)) {
    return {};
  }

  return { [node.key]: updatedText };
}

function readParagraphText(editor: DocxEditorRef, paraId?: string): string | undefined {
  if (!paraId) return undefined;
  return findParagraphByPageContent(editor, paraId)?.text;
}

/**
 * 局部替换统一走 XML 注入（合并 run、消除叠字），由调用方 remount 编辑器。
 */
export async function applyLocalWordSelectionViaXml(
  editor: DocxEditorRef,
  anchor: LocalWordAnchor,
  sanitized: string,
  paraTextHint?: string,
): Promise<LocalWordReplaceResult> {
  const paraText = paraTextHint ?? readParagraphText(editor, anchor.paraId);

  const buffer = await editor.save();
  if (!buffer) return { ok: false };

  const file = new File([buffer], "local-edit.docx", { type: DOCX_MIME });
  const extracted = await extractDocxNodesFromFile(file);

  let translatedMap: Record<string, string> = {};

  const singleBlock = findSingleTargetBlock(extracted.nodes, anchor, paraText);
  if (singleBlock && blockContainsSelection(singleBlock.text, anchor.selectedText)) {
    translatedMap = buildSingleBlockUpdate(singleBlock, anchor.selectedText, sanitized);
  }

  if (!Object.keys(translatedMap).length) {
    const span = findMatchingBlockSpan(extracted.nodes, anchor.selectedText, paraText);
    if (span) {
      translatedMap = buildSpanUpdates(extracted.nodes, span, anchor.selectedText, sanitized);
    }
  }

  if (!Object.keys(translatedMap).length) {
    return { ok: false };
  }

  const result = await injectDocxNodesViaXml(file, extracted.nodes, translatedMap);
  if (!result.buffer.byteLength || result.appliedCount <= 0) {
    return { ok: false };
  }

  return { ok: true, buffer: result.buffer };
}
