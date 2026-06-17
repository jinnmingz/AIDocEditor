import { NextResponse } from "next/server";
import { injectDocxBlocks } from "@/lib/document/docx-processor";
import { getDocumentSession } from "@/lib/document/session-store";
import type { TextBlockUpdate } from "@/lib/document/types";

export const runtime = "nodejs";

type ExportDocxPayload = {
  sessionId?: string;
  updates: TextBlockUpdate[];
};

async function injectFromBuffer(buffer: Buffer, fileName: string, updates: TextBlockUpdate[]) {
  const result = injectDocxBlocks(buffer, fileName, updates);

  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type": result.mimeType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`,
      "X-Applied-Count": String(result.appliedCount),
      "X-Skipped-Ids": result.skippedIds.join(","),
    },
  });
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const updatesRaw = formData.get("updates");

      if (!(file instanceof File) || typeof updatesRaw !== "string") {
        return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
      }

      const updates = JSON.parse(updatesRaw) as TextBlockUpdate[];
      if (!Array.isArray(updates)) {
        return NextResponse.json({ error: "updates 必须是数组" }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      return injectFromBuffer(buffer, file.name, updates);
    }

    const body = (await request.json()) as ExportDocxPayload;

    if (!Array.isArray(body.updates)) {
      return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
    }

    if (!body.sessionId) {
      return NextResponse.json({ error: "缺少 sessionId 或 file" }, { status: 400 });
    }

    const session = getDocumentSession(body.sessionId);
    if (!session) {
      return NextResponse.json({ error: "文档会话已过期，请重新上传" }, { status: 410 });
    }

    if (session.type !== "docx") {
      return NextResponse.json({ error: "会话类型与导出格式不匹配" }, { status: 400 });
    }

    return injectFromBuffer(session.buffer, session.fileName, body.updates);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Word 文档导出失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
