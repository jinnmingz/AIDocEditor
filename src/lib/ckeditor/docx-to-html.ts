import mammoth from "mammoth";

const HEADING_STYLE_MAP = [
  "p[style-name='Heading 1'] => h1:fresh",
  "p[style-name='Heading 2'] => h2:fresh",
  "p[style-name='Heading 3'] => h3:fresh",
  "p[style-name='Heading 4'] => h4:fresh",
  "p[style-name='Heading 5'] => h5:fresh",
  "p[style-name='Heading 6'] => h6:fresh",
  "p[style-name='Title'] => h1.title:fresh",
  "p[style-name='Subtitle'] => h2.subtitle:fresh",
  "p[style-name='Quote'] => blockquote:fresh",
  "p[style-name='Intense Quote'] => blockquote.intense:fresh",
  "r[style-name='Strong'] => strong",
];

export type DocxImportResult = {
  html: string;
  warnings: string[];
};

export async function convertDocxToHtml(file: File): Promise<DocxImportResult> {
  const arrayBuffer = await file.arrayBuffer();

  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      includeDefaultStyleMap: true,
      includeEmbeddedStyleMap: true,
      styleMap: HEADING_STYLE_MAP,
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.readAsBase64String();
        return {
          src: `data:${image.contentType};base64,${base64}`,
        };
      }),
    },
  );

  const html = result.value.trim();
  if (!html) {
    throw new Error("未能从 Word 文档中提取可显示内容");
  }

  return {
    html,
    warnings: result.messages.map((message) => message.message),
  };
}
