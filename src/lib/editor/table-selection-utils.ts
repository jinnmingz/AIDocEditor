import type { DocxEditorRef } from "@eigenpal/docx-editor-react";
import { getSelectedText } from "@eigenpal/docx-editor-core/utils";
import { CellSelection } from "prosemirror-tables";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { textsRoughlyMatch } from "@/lib/editor/docx-paragraph-inject";

type TableCellRange = {
  from: number;
  to: number;
  text: string;
};

type TextBlockRange = {
  from: number;
  to: number;
  text: string;
};

const SENTENCE_END_PATTERN = /[。！？.!?；;]/;
const TABLE_SECTION_LABEL = /(?:Shot content|Composition Suggestion)\s*:/gi;

function getEditorView(editor: DocxEditorRef | null | undefined): EditorView | null {
  return editor?.getEditorRef()?.getView() ?? null;
}

function findTableCellRange(view: EditorView, pos: number): TableCellRange | null {
  if (pos < 0) return null;

  const $pos = view.state.doc.resolve(pos);

  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const node = $pos.node(depth);
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") continue;

    const from = $pos.start(depth);
    const to = $pos.end(depth);
    return {
      from,
      to,
      text: view.state.doc.textBetween(from, to, "\n", "\0"),
    };
  }

  return null;
}

function findTextBlockRange(view: EditorView, pos: number): TextBlockRange | null {
  const $pos = view.state.doc.resolve(pos);

  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const node = $pos.node(depth);
    if (!node.isTextblock) continue;

    const from = $pos.start(depth);
    const to = $pos.end(depth);
    return {
      from,
      to,
      text: view.state.doc.textBetween(from, to, "\n", "\0"),
    };
  }

  return null;
}

function countTextBlocksInRange(view: EditorView, from: number, to: number): number {
  let count = 0;
  view.state.doc.nodesBetween(from, to, (node) => {
    if (node.isTextblock) count += 1;
  });
  return count;
}

function countSectionLabels(text: string): number {
  return text.match(TABLE_SECTION_LABEL)?.length ?? 0;
}

function isDomSelectionOversized(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (countSectionLabels(trimmed) >= 2) return true;
  if (trimmed.includes("\n") && trimmed.length > 48) return true;
  if (trimmed.length > 140) return true;
  return false;
}

function findSentenceRange(text: string, offset: number): { start: number; end: number } {
  const clampedOffset = Math.max(0, Math.min(offset, text.length));

  let start = clampedOffset;
  while (start > 0 && !SENTENCE_END_PATTERN.test(text[start - 1])) {
    start -= 1;
  }

  let end = clampedOffset;
  while (end < text.length && !SENTENCE_END_PATTERN.test(text[end])) {
    end += 1;
  }
  if (end < text.length) {
    end += 1;
  }

  while (end < text.length && /\s/.test(text[end])) {
    end += 1;
  }

  if (end - start < 2 && text.length > 0) {
    return { start: 0, end: Math.min(text.length, 220) };
  }

  return { start, end };
}

function setTextSelection(view: EditorView, from: number, to: number): boolean {
  if (from >= to) return false;

  try {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
    syncDomSelectionFromPm(view, from, to);
    view.focus();
    return true;
  } catch {
    return false;
  }
}

function syncDomSelectionFromPm(view: EditorView, from: number, to: number): void {
  if (typeof window === "undefined") return;

  try {
    const start = view.domAtPos(from);
    const end = view.domAtPos(to);
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  } catch {
    // Eigenpal 会在下一帧重绘选区，忽略 DOM 同步失败
  }
}

function resolvePointerPos(view: EditorView, clientX?: number, clientY?: number): number | null {
  if (clientX !== undefined && clientY !== undefined) {
    const coords = view.posAtCoords({ left: clientX, top: clientY });
    if (coords) return coords.pos;
  }

  if (view.state.selection.empty) return null;
  return view.state.selection.head;
}

export function shouldShrinkTableSelection(view: EditorView): boolean {
  const { selection } = view.state;
  if (selection.empty) return false;
  if (selection instanceof CellSelection) return true;

  const cell = findTableCellRange(view, selection.from);
  if (!cell) return false;

  const selected = view.state.doc.textBetween(selection.from, selection.to, "\n", "\0");
  if (!selected.trim() || !cell.text.trim()) return false;

  if (textsRoughlyMatch(selected, cell.text)) return true;
  if (countTextBlocksInRange(view, selection.from, selection.to) > 1) return true;
  if (countSectionLabels(selected) >= 2) return true;
  if (selected.includes("\n") && selected.length > 48) return true;

  const ratio = selected.length / Math.max(cell.text.length, 1);
  if (ratio >= 0.42) return true;
  if (selected.length > 140) return true;

  return false;
}

function shrinkToSentenceAtPos(view: EditorView, pos: number): boolean {
  const anchor = resolveTableSentenceAtPos(view, pos);
  if (!anchor) return false;
  return setTextSelection(view, anchor.from, anchor.to);
}

export type TableSentenceAnchor = {
  text: string;
  from: number;
  to: number;
};

/** 只读：根据指针位置计算表格内单句（不修改选区） */
export function resolveTableSentenceAtPointer(
  editor: DocxEditorRef | null | undefined,
  clientX?: number,
  clientY?: number,
): TableSentenceAnchor | null {
  const view = getEditorView(editor);
  if (!view) return null;

  const pos = resolvePointerPos(view, clientX, clientY);
  if (pos === null) return null;
  if (!findTableCellRange(view, pos)) return null;

  return resolveTableSentenceAtPos(view, pos);
}

function resolveTableSentenceAtPos(view: EditorView, pos: number): TableSentenceAnchor | null {
  const block = findTextBlockRange(view, pos);
  if (!block) return null;

  const localOffset = Math.max(0, Math.min(pos - block.from, block.text.length));
  const sentence = findSentenceRange(block.text, localOffset);
  const from = block.from + sentence.start;
  const to = block.from + sentence.end;
  const text = block.text.slice(sentence.start, sentence.end).trim();

  if (!text || to <= from) return null;
  return { text, from, to };
}

export function readSentenceTextAtPointer(
  editor: DocxEditorRef | null | undefined,
  clientX?: number,
  clientY?: number,
): string {
  return resolveTableSentenceAtPointer(editor, clientX, clientY)?.text ?? "";
}

/**
 * 表格内局部 AI：避免整格/跨段选区。
 * 按住 Shift 可保留大段选区（整格优化场景）。
 */
export function normalizeTableSelectionForLocalAi(
  editor: DocxEditorRef | null | undefined,
  clientX?: number,
  clientY?: number,
  options?: { allowLargeSelection?: boolean },
): boolean {
  if (options?.allowLargeSelection) return false;

  const view = getEditorView(editor);
  if (!view) return false;

  const pos = resolvePointerPos(view, clientX, clientY);
  if (pos === null) return false;

  const inTable = findTableCellRange(view, pos) !== null;
  if (!inTable) return false;

  const domText = typeof window !== "undefined" ? getSelectedText().trim() : "";
  const pmNeedsShrink = shouldShrinkTableSelection(view);
  const domNeedsShrink = domText ? isDomSelectionOversized(domText) : false;

  if (!pmNeedsShrink && !domNeedsShrink) return false;

  return shrinkToSentenceAtPos(view, pos);
}

/** Eigenpal 会在 mouseup 之后才把选区扩成整格，需延迟多次重试 */
export function scheduleNormalizeTableSelection(
  editor: DocxEditorRef | null | undefined,
  clientX: number,
  clientY: number,
  options?: { allowLargeSelection?: boolean; onComplete?: () => void },
): void {
  const run = () => {
    normalizeTableSelectionForLocalAi(editor, clientX, clientY, options);
  };

  run();
  window.requestAnimationFrame(() => {
    run();
    window.requestAnimationFrame(run);
  });
  window.setTimeout(run, 0);
  window.setTimeout(run, 50);
  window.setTimeout(() => {
    run();
    options?.onComplete?.();
  }, 120);
}

export function readPmSelectionText(editor: DocxEditorRef | null | undefined): string {
  const view = getEditorView(editor);
  if (!view || view.state.selection.empty || view.state.selection instanceof CellSelection) {
    return "";
  }

  const { from, to } = view.state.selection;
  return view.state.doc.textBetween(from, to, "\n", "\0").trim();
}

export function isLikelyWholeCellSelection(editor: DocxEditorRef | null | undefined): boolean {
  const view = getEditorView(editor);
  if (!view) {
    return isDomSelectionOversized(getSelectedText().trim());
  }

  const { selection } = view.state;
  if (!selection.empty && !(selection instanceof CellSelection)) {
    const selected = view.state.doc.textBetween(selection.from, selection.to, "\n", "\0");
    if (selected.trim() && !isDomSelectionOversized(selected)) {
      return false;
    }
  }

  if (selection instanceof CellSelection) return true;
  if (!selection.empty && shouldShrinkTableSelection(view)) return true;
  return isDomSelectionOversized(getSelectedText().trim());
}
