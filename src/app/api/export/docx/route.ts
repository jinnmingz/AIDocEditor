import { NextResponse } from "next/server";
import { injectDocxBlocks } from "@/lib/document/docx-processor";
import { getDocumentSession } from "@/lib/document/session-store";
import type { TextBlockUpdate } from "@/lib/document/types";

export const runtime = "nodejs";

type ExportDocxPayload = {
  sessionId: string;
  updates: TextBlockUpdate[];
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ExportDocxPayload;

    if (!body.sessionId || !Array.isArray(body.updates)) {
      return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
    }

    const session = getDocumentSession(body.sessionId);
    if (!session) {
      return NextResponse.json({ error: "文档会话已过期，请重新上传" }, { status: 410 });
    }

    if (session.type !== "docx") {
      return NextResponse.json({ error: "会话类型与导出格式不匹配" }, { status: 400 });
    }

    const result = injectDocxBlocks(session.buffer, session.fileName, body.updates);

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`,
        "X-Applied-Count": String(result.appliedCount),
        "X-Skipped-Ids": result.skippedIds.join(","),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Word 文档导出失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
