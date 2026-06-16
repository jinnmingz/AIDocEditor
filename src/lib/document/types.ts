export type DocumentType = "docx" | "xlsx";

export type TextBlockKind = "text" | "number" | "richText";

export interface TextBlock {
  id: string;
  text: string;
  meta?: {
    part?: string;
    sheet?: string;
    address?: string;
    kind?: TextBlockKind;
  };
}

export interface TextBlockUpdate {
  id: string;
  text: string;
}

export interface ExtractStats {
  totalBlocks: number;
  preservedImages?: number;
  preservedTables?: number;
  preservedFormulas?: number;
  preservedMergedCells?: number;
  skippedEmpty?: number;
}

export interface ExtractResult {
  sessionId: string;
  fileName: string;
  type: DocumentType;
  blocks: TextBlock[];
  stats: ExtractStats;
}

export interface InjectResult {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  appliedCount: number;
  skippedIds: string[];
}
