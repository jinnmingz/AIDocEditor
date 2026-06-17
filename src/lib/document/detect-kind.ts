export type DocumentKind = "docx" | "xlsx" | null;

export function detectDocumentKind(file: File): DocumentKind {
  const name = file.name.toLowerCase();
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".xlsx")) return "xlsx";
  return null;
}

export const ACCEPT_DOCUMENT_TYPES =
  ".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
