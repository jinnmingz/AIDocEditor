export type SupportedImportFormat = "pdf" | "docx";

const FORMAT_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function getImportAcceptTypes() {
  return FORMAT_ACCEPT;
}

function getFormat(file: File): SupportedImportFormat | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return "pdf";
  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) return "docx";
  return null;
}

async function extractTextFromPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const data = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({
    data,
    disableStream: true,
    disableAutoFetch: true,
    useWorkerFetch: false,
  }).promise;

  const pages: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join("")
      .trim();
    if (pageText) pages.push(pageText);
  }

  return pages.join("\n\n");
}

async function extractTextFromDocx(file: File): Promise<string> {
  const { extractDocxText } = await import("@/lib/docx-extract");
  return extractDocxText(await file.arrayBuffer());
}

export async function importDocumentText(file: File): Promise<string> {
  const format = getFormat(file);
  if (!format) {
    throw new Error("仅支持 .pdf 与 .docx 文件");
  }

  try {
    const text = format === "pdf" ? await extractTextFromPdf(file) : await extractTextFromDocx(file);

    if (!text) {
      throw new Error(
        format === "pdf"
          ? "未能从 PDF 中提取文本，可能是扫描件或图片型 PDF，需 OCR 后才能导入"
          : "未能从 Word 文档中提取文本",
      );
    }

    return text;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("未能从")) {
      throw error;
    }

    const detail = error instanceof Error ? error.message : "未知错误";
    throw new Error(
      format === "pdf"
        ? `PDF 解析失败：${detail}`
        : `Word 文档解析失败：${detail}`,
    );
  }
}
