import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Document as XmlDocument, Element as XmlElement, Node as XmlNode } from "@xmldom/xmldom";
import PizZip from "pizzip";
import type { ExtractResult, InjectResult, TextBlock, TextBlockUpdate } from "./types";
import { createDocumentSession } from "./session-store";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

const EDITABLE_PART_PATTERNS = [
  /^word\/document\.xml$/,
  /^word\/header\d+\.xml$/,
  /^word\/footer\d+\.xml$/,
  /^word\/footnotes\.xml$/,
  /^word\/endnotes\.xml$/,
];

type DocxPart = {
  key: string;
  path: string;
};

type DocxExtractStats = {
  preservedImages: number;
  preservedTables: number;
};

function isElement(node: XmlNode): node is XmlElement {
  return node.nodeType === node.ELEMENT_NODE;
}

function getEditableParts(zip: PizZip): DocxPart[] {
  const parts: DocxPart[] = [];

  for (const path of Object.keys(zip.files)) {
    if (!EDITABLE_PART_PATTERNS.some((pattern) => pattern.test(path))) continue;

    const key = path
      .replace(/^word\//, "")
      .replace(/\.xml$/, "")
      .replace(/\//g, "-");

    parts.push({ key, path });
  }

  return parts.sort((a, b) => a.path.localeCompare(b.path));
}

function parseXmlDocument(xml: string, partPath: string): XmlDocument {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  const parserError = doc.getElementsByTagName("parsererror")[0];
  if (parserError) {
    throw new Error(`${partPath} XML 结构无效`);
  }

  return doc;
}

function walkTextNodes(root: XmlNode, nodes: XmlElement[]) {
  for (let i = 0; i < root.childNodes.length; i += 1) {
    const node = root.childNodes[i];
    if (!isElement(node)) continue;

    if (node.localName === "t" && node.namespaceURI === W_NS) {
      nodes.push(node);
    }

    walkTextNodes(node, nodes);
  }
}

function collectParagraphElements(root: XmlNode, paragraphs: XmlElement[]) {
  for (let i = 0; i < root.childNodes.length; i += 1) {
    const node = root.childNodes[i];
    if (!isElement(node)) continue;

    if (node.localName === "p" && node.namespaceURI === W_NS) {
      paragraphs.push(node);
    }

    collectParagraphElements(node, paragraphs);
  }
}

function getParagraphText(paragraph: XmlElement): string {
  const textNodes: XmlElement[] = [];
  walkTextNodes(paragraph, textNodes);
  return textNodes.map(getTextNodeValue).join("");
}

function collectTextRuns(paragraph: XmlElement): XmlElement[] {
  const runs: XmlElement[] = [];

  for (let i = 0; i < paragraph.childNodes.length; i += 1) {
    const node = paragraph.childNodes[i];
    if (!isElement(node)) continue;
    if (node.localName === "r" && node.namespaceURI === W_NS) {
      runs.push(node);
    }
  }

  return runs;
}

function getRunText(run: XmlElement): string {
  const textNodes: XmlElement[] = [];
  walkTextNodes(run, textNodes);
  return textNodes.map(getTextNodeValue).join("");
}

function getOrCreateTextNodeInRun(run: XmlElement): XmlElement | null {
  const textNodes: XmlElement[] = [];
  walkTextNodes(run, textNodes);
  if (textNodes[0]) return textNodes[0];

  const ownerDocument = run.ownerDocument;
  if (!ownerDocument) return null;

  const textNode = ownerDocument.createElementNS(W_NS, "w:t");
  run.appendChild(textNode);
  return textNode;
}

function setParagraphText(paragraph: XmlElement, text: string): boolean {
  const runs = collectTextRuns(paragraph);

  if (runs.length > 0) {
    const primaryRun = runs.find((run) => getRunText(run).trim().length > 0) ?? runs[0];
    const primaryTextNode = getOrCreateTextNodeInRun(primaryRun);
    if (!primaryTextNode) return false;

    setTextNodeValue(primaryTextNode, text);

    for (const run of runs) {
      if (run === primaryRun) continue;
      const textNodes: XmlElement[] = [];
      walkTextNodes(run, textNodes);
      for (const node of textNodes) {
        setTextNodeValue(node, "");
      }
    }

    return true;
  }

  const textNodes: XmlElement[] = [];
  walkTextNodes(paragraph, textNodes);
  if (textNodes.length === 0) return false;

  setTextNodeValue(textNodes[0], text);
  for (let i = 1; i < textNodes.length; i += 1) {
    setTextNodeValue(textNodes[i], "");
  }

  return true;
}

function countStructuralElements(root: XmlNode, stats: DocxExtractStats) {
  if (!isElement(root)) return;

  if (root.localName === "drawing" && root.namespaceURI === W_NS) {
    stats.preservedImages += 1;
  }

  if (root.localName === "tbl" && root.namespaceURI === W_NS) {
    stats.preservedTables += 1;
  }

  for (let i = 0; i < root.childNodes.length; i += 1) {
    countStructuralElements(root.childNodes[i], stats);
  }
}

function getTextNodeValue(node: XmlElement): string {
  return node.textContent ?? "";
}

function setTextNodeValue(node: XmlElement, text: string) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }

  const ownerDocument = node.ownerDocument;
  if (!ownerDocument) return;

  node.appendChild(ownerDocument.createTextNode(text));

  if (/^\s|\s$/.test(text)) {
    node.setAttribute("xml:space", "preserve");
  } else {
    node.removeAttribute("xml:space");
  }
}

function extractBlocksFromPart(part: DocxPart, xml: string): {
  blocks: TextBlock[];
  stats: DocxExtractStats;
} {
  const doc = parseXmlDocument(xml, part.path);
  const stats: DocxExtractStats = {
    preservedImages: 0,
    preservedTables: 0,
  };

  if (doc.documentElement) {
    countStructuralElements(doc.documentElement, stats);
  }

  const paragraphs: XmlElement[] = [];
  if (doc.documentElement) {
    collectParagraphElements(doc.documentElement, paragraphs);
  }

  const blocks: TextBlock[] = [];

  paragraphs.forEach((paragraph, index) => {
    const text = getParagraphText(paragraph);
    if (!text.trim()) return;

    blocks.push({
      id: `${part.key}-p-${index}`,
      text,
      meta: {
        part: part.key,
        kind: "text",
      },
    });
  });

  return { blocks, stats };
}

function walkAndCollectTextNodes(doc: XmlDocument): XmlElement[] {
  const nodes: XmlElement[] = [];
  if (doc.documentElement) {
    walkTextNodes(doc.documentElement, nodes);
  }
  return nodes;
}

function parseBlockId(
  id: string,
): { partKey: string; kind: "p" | "t"; index: number } | null {
  const paragraphMatch = id.match(/^(.+)-p-(\d+)$/);
  if (paragraphMatch) {
    return {
      partKey: paragraphMatch[1],
      kind: "p",
      index: Number.parseInt(paragraphMatch[2], 10),
    };
  }

  const textMatch = id.match(/^(.+)-t-(\d+)$/);
  if (textMatch) {
    return {
      partKey: textMatch[1],
      kind: "t",
      index: Number.parseInt(textMatch[2], 10),
    };
  }

  return null;
}

export function extractDocxBlocks(
  buffer: Buffer,
  fileName: string,
): ExtractResult {
  const zip = new PizZip(buffer);
  const parts = getEditableParts(zip);

  if (parts.length === 0) {
    throw new Error("未找到可解析的 Word 文档结构");
  }

  const blocks: TextBlock[] = [];
  const aggregateStats: DocxExtractStats = {
    preservedImages: 0,
    preservedTables: 0,
  };
  let skippedEmpty = 0;

  for (const part of parts) {
    const file = zip.file(part.path);
    const xml = file?.asText();
    if (!xml) continue;

    const { blocks: partBlocks, stats } = extractBlocksFromPart(part, xml);
    blocks.push(...partBlocks);
    aggregateStats.preservedImages += stats.preservedImages;
    aggregateStats.preservedTables += stats.preservedTables;
    const partDoc = parseXmlDocument(xml, part.path);
    const partParagraphs: XmlElement[] = [];
    if (partDoc.documentElement) {
      collectParagraphElements(partDoc.documentElement, partParagraphs);
    }
    skippedEmpty += partParagraphs.length - partBlocks.length;
  }

  if (blocks.length === 0) {
    throw new Error("未能从 Word 文档中提取可编辑文本");
  }

  const session = createDocumentSession("docx", buffer, fileName);

  return {
    sessionId: session.id,
    fileName,
    type: "docx",
    blocks,
    stats: {
      totalBlocks: blocks.length,
      preservedImages: aggregateStats.preservedImages,
      preservedTables: aggregateStats.preservedTables,
      skippedEmpty,
    },
  };
}

export function injectDocxBlocks(
  originalBuffer: Buffer,
  fileName: string,
  updates: TextBlockUpdate[],
): InjectResult {
  const zip = new PizZip(originalBuffer);
  const parts = getEditableParts(zip);
  const paragraphUpdatesByPart = new Map<string, Map<number, string>>();
  const textUpdatesByPart = new Map<string, Map<number, string>>();
  const skippedIds: string[] = [];

  for (const update of updates) {
    const parsed = parseBlockId(update.id);
    if (!parsed) {
      skippedIds.push(update.id);
      continue;
    }

    const bucket =
      parsed.kind === "p"
        ? paragraphUpdatesByPart
        : textUpdatesByPart;

    if (!bucket.has(parsed.partKey)) {
      bucket.set(parsed.partKey, new Map());
    }

    bucket.get(parsed.partKey)!.set(parsed.index, update.text);
  }

  let appliedCount = 0;

  for (const part of parts) {
    const partParagraphUpdates = paragraphUpdatesByPart.get(part.key);
    const partTextUpdates = textUpdatesByPart.get(part.key);
    if (!partParagraphUpdates?.size && !partTextUpdates?.size) continue;

    const file = zip.file(part.path);
    const xml = file?.asText();
    if (!xml) continue;

    const doc = parseXmlDocument(xml, part.path);

    if (partParagraphUpdates?.size) {
      const paragraphs: XmlElement[] = [];
      if (doc.documentElement) {
        collectParagraphElements(doc.documentElement, paragraphs);
      }

      for (const [paragraphIndex, text] of partParagraphUpdates) {
        const paragraph = paragraphs[paragraphIndex];
        if (!paragraph || !setParagraphText(paragraph, text)) {
          skippedIds.push(`${part.key}-p-${paragraphIndex}`);
          continue;
        }

        appliedCount += 1;
      }
    }

    if (partTextUpdates?.size) {
      const textNodes = walkAndCollectTextNodes(doc);

      for (const [nodeIndex, text] of partTextUpdates) {
        const node = textNodes[nodeIndex];
        if (!node) {
          skippedIds.push(`${part.key}-t-${nodeIndex}`);
          continue;
        }

        setTextNodeValue(node, text);
        appliedCount += 1;
      }
    }

    const serializer = new XMLSerializer();
    zip.file(part.path, serializer.serializeToString(doc));
  }

  const outputBuffer = zip.generate({
    type: "nodebuffer",
    compression: "DEFLATE",
  }) as Buffer;

  const baseName = fileName.replace(/\.docx$/i, "");

  return {
    buffer: outputBuffer,
    fileName: `${baseName}-polished.docx`,
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    appliedCount,
    skippedIds,
  };
}
