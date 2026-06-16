import { NextResponse } from "next/server";
import { extractExcelBlocks } from "@/lib/document/excel-processor";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "请上传 .xlsx 文件" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json({ error: "仅支持 .xlsx 格式" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await extractExcelBlocks(buffer, file.name);

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Excel 文档解析失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
