import type { ExtractResult, TextBlockUpdate } from "@/lib/document/types";
import type { ExtractedTextNodes, TextNodeMap, WordXmlTextNode } from "@/lib/editor/text-node-map";

export type DocxXmlTextNode = WordXmlTextNode;

export type DocxXmlExtracted = ExtractedTextNodes & {
  sessionId: string;
  nodes: DocxXmlTextNode[];
};

function makeNodeKey(index: number): string {
  return `node_${index}`;
}

export async function extractDocxNodesFromFile(file: File): Promise<DocxXmlExtracted> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/parse/docx", {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json()) as ExtractResult & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Word 文档解析失败");
  }

  const nodes: DocxXmlTextNode[] = payload.blocks.map((block, index) => ({
    key: makeNodeKey(index + 1),
    kind: "word-xml" as const,
    blockId: block.id,
    text: block.text,
  }));

  const map = Object.fromEntries(nodes.map((node) => [node.key, node.text]));

  return {
    sessionId: payload.sessionId,
    nodes,
    map,
  };
}

export function buildDocxBlockUpdates(
  registry: DocxXmlTextNode[],
  translatedMap: TextNodeMap,
): TextBlockUpdate[] {
  return registry
    .filter((entry) => translatedMap[entry.key] !== undefined)
    .filter((entry) => translatedMap[entry.key] !== entry.text)
    .map((entry) => ({
      id: entry.blockId,
      text: translatedMap[entry.key],
    }));
}

export async function injectDocxNodesViaXml(
  file: File,
  registry: DocxXmlTextNode[],
  translatedMap: TextNodeMap,
): Promise<{ buffer: ArrayBuffer; appliedCount: number; skippedIds: string[] }> {
  const updates = buildDocxBlockUpdates(registry, translatedMap);

  if (!updates.length) {
    return { buffer: new ArrayBuffer(0), appliedCount: 0, skippedIds: [] };
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("updates", JSON.stringify(updates));

  const response = await fetch("/api/export/docx", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? "Word 文档注入失败");
  }

  const appliedCount = Number.parseInt(response.headers.get("X-Applied-Count") ?? "0", 10);
  const skippedIds = (response.headers.get("X-Skipped-Ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  return {
    buffer: await response.arrayBuffer(),
    appliedCount,
    skippedIds,
  };
}