import { NextResponse } from "next/server";
import { extractDocxBlocks } from "@/lib/document/docx-processor";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请上传 .docx 文件" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json({ error: "仅支持 .docx 格式" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = extractDocxBlocks(buffer, file.name);

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Word 文档解析失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
