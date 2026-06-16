import { NextResponse } from "next/server";
import { buildExcelBlockKindMap, injectExcelBlocks } from "@/lib/document/excel-processor";
import { getDocumentSession } from "@/lib/document/session-store";
import type { TextBlock, TextBlockUpdate } from "@/lib/document/types";

export const runtime = "nodejs";

type ExportXlsxPayload = {
  sessionId: string;
  updates: TextBlockUpdate[];
  blocks?: TextBlock[];
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ExportXlsxPayload;

    if (!body.sessionId || !Array.isArray(body.updates)) {
      return NextResponse.json({ error: "请求参数无效" }, { status: 400 });
    }

    const session = getDocumentSession(body.sessionId);
    if (!session) {
      return NextResponse.json({ error: "文档会话已过期，请重新上传" }, { status: 410 });
    }

    if (session.type !== "xlsx") {
      return NextResponse.json({ error: "会话类型与导出格式不匹配" }, { status: 400 });
    }

    const blockKinds = body.blocks ? buildExcelBlockKindMap(body.blocks) : new Map();
    const result = await injectExcelBlocks(
      session.buffer,
      session.fileName,
      body.updates,
      blockKinds,
    );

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
    const message = error instanceof Error ? error.message : "Excel 文档导出失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
