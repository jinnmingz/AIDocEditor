const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

type ExtractStats = {
  imageCount: number;
  tableCount: number;
  paragraphCount: number;
};

function isElement(node: Node): node is Element {
  return node.nodeType === Node.ELEMENT_NODE;
}

function hasDrawing(element: Element): boolean {
  return (
    element.getElementsByTagNameNS(W_NS, "drawing").length > 0 ||
    element.getElementsByTagNameNS(W_NS, "pict").length > 0 ||
    element.getElementsByTagNameNS(W_NS, "object").length > 0
  );
}

function extractParagraphText(paragraph: Element): string {
  const parts: string[] = [];

  for (const node of paragraph.childNodes) {
    if (!isElement(node)) continue;

    if (node.localName === "r") {
      for (const child of node.childNodes) {
        if (!isElement(child)) continue;
        if (child.localName === "t" && child.textContent) {
          parts.push(child.textContent);
        } else if (child.localName === "tab") {
          parts.push("\t");
        } else if (child.localName === "br") {
          parts.push("\n");
        }
      }
    } else if (node.localName === "hyperlink") {
      parts.push(extractParagraphText(node));
    }
  }

  return parts.join("").replace(/\s+\n/g, "\n").trim();
}

function extractBlockContent(container: Element, stats: ExtractStats): string[] {
  const lines: string[] = [];

  for (const node of container.childNodes) {
    if (!isElement(node)) continue;

    switch (node.localName) {
      case "p": {
        stats.paragraphCount += 1;
        const text = extractParagraphText(node);
        const containsImage = hasDrawing(node);

        if (containsImage) {
          stats.imageCount += 1;
          lines.push(text ? `${text} [图片]` : "[图片]");
        } else if (text) {
          lines.push(text);
        }
        break;
      }
      case "tbl": {
        stats.tableCount += 1;
        lines.push("");
        lines.push(...extractTable(node, stats));
        lines.push("");
        break;
      }
      case "sdt":
      case "sdtContent":
      case "txbxContent":
        lines.push(...extractBlockContent(node, stats));
        break;
      case "sectPr":
        break;
      default:
        if (node.children.length > 0) {
          lines.push(...extractBlockContent(node, stats));
        }
        break;
    }
  }

  return lines;
}

function extractTable(table: Element, stats: ExtractStats): string[] {
  const lines: string[] = [];

  for (const node of table.childNodes) {
    if (!isElement(node) || node.localName !== "tr") continue;

    const cellTexts: string[] = [];
    for (const cellNode of node.childNodes) {
      if (!isElement(cellNode) || cellNode.localName !== "tc") continue;
      const cellContent = extractBlockContent(cellNode, stats).join("\n").trim();
      cellTexts.push(cellContent || "[空]");
    }

    if (cellTexts.some((text) => text && text !== "[空]")) {
      lines.push(cellTexts.join(" | "));
    }
  }

  return lines;
}

function normalizeExtractedText(lines: string[]): string {
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildImportNote(stats: ExtractStats): string {
  const notes: string[] = [];

  if (stats.imageCount > 0) {
    notes.push(`已跳过 ${stats.imageCount} 处图片（以 [图片] 标记）`);
  }

  if (stats.tableCount > 0) {
    notes.push(`已保留 ${stats.tableCount} 个表格的文本结构（列之间以 | 分隔）`);
  }

  if (notes.length === 0) return "";

  return `\n\n---\n[导入说明] ${notes.join("；")}。可在下方继续编辑文本内容。`;
}

export async function extractDocxText(arrayBuffer: ArrayBuffer): Promise<string> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const documentXml = await zip.file("word/document.xml")?.async("string");

  if (!documentXml) {
    throw new Error("无效的 Word 文档结构");
  }

  const xmlDoc = new DOMParser().parseFromString(documentXml, "application/xml");
  const parserError = xmlDoc.getElementsByTagName("parsererror")[0];
  if (parserError) {
    throw new Error("Word 文档 XML 解析失败");
  }

  const body = xmlDoc.getElementsByTagNameNS(W_NS, "body")[0];
  if (!body) {
    throw new Error("Word 文档缺少正文内容");
  }

  const stats: ExtractStats = {
    imageCount: 0,
    tableCount: 0,
    paragraphCount: 0,
  };

  const lines = extractBlockContent(body, stats);
  const text = normalizeExtractedText(lines);

  if (!text) {
    throw new Error("未能从 Word 文档中提取文本");
  }

  return text + buildImportNote(stats);
}
