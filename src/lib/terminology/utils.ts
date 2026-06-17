import type { TermEntry } from "@/lib/terminology/types";

export function createTermId(): string {
  return `term-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeTermEntry(source: string, target: string, id?: string): TermEntry | null {
  const trimmedSource = source.trim();
  const trimmedTarget = target.trim();
  if (!trimmedSource || !trimmedTarget) return null;

  return {
    id: id ?? createTermId(),
    source: trimmedSource,
    target: trimmedTarget,
  };
}

export function exportTermsToJson(terms: TermEntry[]): string {
  return JSON.stringify(
    terms.map(({ source, target }) => ({ source, target })),
    null,
    2,
  );
}

export function exportTermsToCsv(terms: TermEntry[]): string {
  const escape = (value: string) => {
    if (/[",\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const lines = ["source,target", ...terms.map((term) => `${escape(term.source)},${escape(term.target)}`)];
  return lines.join("\n");
}

export function parseTermsFromJson(raw: string): TermEntry[] {
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("JSON 格式无效：需要术语数组");
  }

  const terms: TermEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const source = typeof record.source === "string" ? record.source : "";
    const target = typeof record.target === "string" ? record.target : "";
    const id = typeof record.id === "string" ? record.id : undefined;
    const entry = normalizeTermEntry(source, target, id);
    if (entry) terms.push(entry);
  }

  return terms;
}

export function parseTermsFromCsv(raw: string): TermEntry[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const hasHeader =
    lines[0]?.toLowerCase().includes("source") && lines[0]?.toLowerCase().includes("target");
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const terms: TermEntry[] = [];
  for (const line of dataLines) {
    const columns = splitCsvLine(line);
    if (columns.length < 2) continue;
    const entry = normalizeTermEntry(columns[0] ?? "", columns[1] ?? "");
    if (entry) terms.push(entry);
  }

  return terms;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  result.push(current);
  return result;
}

export function mergeTerms(existing: TermEntry[], incoming: TermEntry[]): TermEntry[] {
  const map = new Map<string, TermEntry>();

  for (const term of existing) {
    map.set(term.source.toLowerCase(), term);
  }

  for (const term of incoming) {
    const key = term.source.toLowerCase();
    const previous = map.get(key);
    map.set(key, previous ? { ...previous, target: term.target } : term);
  }

  return Array.from(map.values()).sort((a, b) => a.source.localeCompare(b.source, "zh-CN"));
}
