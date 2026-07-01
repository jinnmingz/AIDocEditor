"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TermEntry } from "@/lib/terminology/types";
import {
  exportTermsToCsv,
  exportTermsToJson,
  parseTermsFromCsv,
  parseTermsFromJson,
} from "@/lib/terminology/utils";
import { useTerminologyStore } from "@/stores/useTerminologyStore";
import { cn } from "@/lib/utils";

type EditingState = {
  id: string;
  source: string;
  target: string;
} | null;

type TerminologyManagerProps = {
  variant?: "page" | "embedded";
  onClose?: () => void;
};

export function TerminologyManager({ variant = "page", onClose }: TerminologyManagerProps) {
  const terms = useTerminologyStore((state) => state.terms);
  const addTerm = useTerminologyStore((state) => state.addTerm);
  const updateTerm = useTerminologyStore((state) => state.updateTerm);
  const removeTerm = useTerminologyStore((state) => state.removeTerm);
  const importTerms = useTerminologyStore((state) => state.importTerms);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [editing, setEditing] = useState<EditingState>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredTerms = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return terms;

    return terms.filter(
      (term) =>
        term.source.toLowerCase().includes(normalized) ||
        term.target.toLowerCase().includes(normalized),
    );
  }, [query, terms]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 2400);
  };

  const handleAdd = () => {
    const result = addTerm(newSource, newTarget);
    if (result === "invalid") {
      showNotice("请填写完整的原文与译文");
      return;
    }

    setNewSource("");
    setNewTarget("");
    showNotice(result === "updated" ? "已更新已有术语的译文" : "术语已添加");
  };

  const handleSaveEdit = () => {
    if (!editing) return;

    const result = updateTerm(editing.id, editing.source, editing.target);
    if (result === "invalid") {
      showNotice("保存失败：请检查内容，或原文与其他条目重复");
      return;
    }

    setEditing(null);
    showNotice("术语已更新");
  };

  const handleExportJson = () => {
    const blob = new Blob([exportTermsToJson(terms)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, "terminology.json");
  };

  const handleExportCsv = () => {
    const blob = new Blob([exportTermsToCsv(terms)], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, "terminology.csv");
  };

  const handleImportFile = async (file: File) => {
    const raw = await file.text();
    const lowerName = file.name.toLowerCase();

    try {
      const parsed =
        lowerName.endsWith(".csv") || lowerName.endsWith(".txt")
          ? parseTermsFromCsv(raw)
          : parseTermsFromJson(raw);

      if (parsed.length === 0) {
        showNotice("未识别到有效术语");
        return;
      }

      importTerms(parsed, "merge");
      showNotice(`已导入 ${parsed.length} 条术语（重复原文将更新译文）`);
    } catch {
      showNotice("导入失败：请检查文件格式");
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col bg-[var(--color-background)]",
        variant === "page" ? "min-h-screen" : "min-h-0 flex-1",
      )}
    >
      <header className="shrink-0 border-b border-[var(--color-border)] bg-white">
        <div
          className={cn(
            "flex h-14 items-center justify-between gap-4 px-5",
            variant === "page" ? "mx-auto max-w-5xl" : "",
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            {variant === "page" ? (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" asChild>
                <Link href="/">
                  <ArrowLeftIcon className="h-3.5 w-3.5" />
                  返回工作台
                </Link>
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={onClose}>
                <ArrowLeftIcon className="h-3.5 w-3.5" />
                返回工作台
              </Button>
            )}
            <div className="hidden h-5 w-px bg-[var(--color-border-subtle)] sm:block" />
            <div className="flex min-w-0 items-center gap-2">
              <BookOpenIcon className="h-4 w-4 shrink-0 text-[var(--color-accent)]" />
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-[var(--color-text-primary)]">
                  本地术语库
                </h1>
                <p className="truncate text-xs text-[var(--color-text-muted)]">
                  共 {terms.length} 条 · AI 翻译时将优先遵循这些映射
                </p>
              </div>
            </div>
          </div>

          {notice && (
            <p className="rounded-md bg-[var(--color-accent-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--color-accent)]">
              {notice}
            </p>
          )}
        </div>
      </header>

      <main
        className={cn(
          "flex w-full flex-1 flex-col gap-5 overflow-y-auto px-5 py-6",
          variant === "page" ? "mx-auto max-w-5xl" : "",
        )}
      >
        <section className="rounded-xl border border-[var(--color-border)] bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">添加术语</h2>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            原文与译文一一对应；若原文已存在，将更新其译文。
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Input
              value={newSource}
              onChange={(event) => setNewSource(event.target.value)}
              placeholder="原文，如 Wuxia"
              onKeyDown={(event) => {
                if (event.key === "Enter") handleAdd();
              }}
            />
            <Input
              value={newTarget}
              onChange={(event) => setNewTarget(event.target.value)}
              placeholder="译文，如 武侠"
              onKeyDown={(event) => {
                if (event.key === "Enter") handleAdd();
              }}
            />
            <Button type="button" className="gap-1.5 sm:w-auto" onClick={handleAdd}>
              <PlusIcon className="h-3.5 w-3.5" />
              添加
            </Button>
          </div>
        </section>

        <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--color-border)] bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border-subtle)] p-4">
            <div className="relative min-w-[200px] flex-1">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索原文或译文…"
                className="pl-8"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.txt,application/json,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleImportFile(file);
              }}
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon className="h-3.5 w-3.5" />
              导入
            </Button>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={handleExportJson}>
              <DownloadIcon className="h-3.5 w-3.5" />
              导出 JSON
            </Button>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={handleExportCsv}>
              <DownloadIcon className="h-3.5 w-3.5" />
              导出 CSV
            </Button>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            {filteredTerms.length === 0 ? (
              <p className="px-4 py-16 text-center text-sm text-[var(--color-text-muted)]">
                {terms.length === 0 ? "暂无术语，请在上方添加或导入" : "没有匹配的术语"}
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[var(--color-border-subtle)] bg-[var(--color-background)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium text-[var(--color-text-secondary)]">原文</th>
                    <th className="px-4 py-2.5 font-medium text-[var(--color-text-secondary)]">译文</th>
                    <th className="w-24 px-4 py-2.5 text-right font-medium text-[var(--color-text-secondary)]">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTerms.map((term) => (
                    <TermRow
                      key={term.id}
                      term={term}
                      editing={editing}
                      onEdit={setEditing}
                      onCancelEdit={() => setEditing(null)}
                      onSaveEdit={handleSaveEdit}
                      onRemove={removeTerm}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

type TermRowProps = {
  term: TermEntry;
  editing: EditingState;
  onEdit: (state: EditingState) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onRemove: (id: string) => void;
};

function TermRow({ term, editing, onEdit, onCancelEdit, onSaveEdit, onRemove }: TermRowProps) {
  const isEditing = editing?.id === term.id;

  if (isEditing && editing) {
    return (
      <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-accent-subtle)]/40">
        <td className="px-4 py-2">
          <Input
            value={editing.source}
            onChange={(event) => onEdit({ ...editing, source: event.target.value })}
            autoFocus
          />
        </td>
        <td className="px-4 py-2">
          <Input
            value={editing.target}
            onChange={(event) => onEdit({ ...editing, target: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSaveEdit();
              if (event.key === "Escape") onCancelEdit();
            }}
          />
        </td>
        <td className="px-4 py-2">
          <div className="flex justify-end gap-1">
            <Button type="button" size="sm" onClick={onSaveEdit}>
              保存
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={onCancelEdit} aria-label="取消编辑">
              <XIcon className="h-3.5 w-3.5" />
            </Button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="group border-b border-[var(--color-border-subtle)] hover:bg-[var(--color-background)]">
      <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">{term.source}</td>
      <td className={cn("px-4 py-3 text-[var(--color-text-secondary)]")}>{term.target}</td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onEdit({ id: term.id, source: term.source, target: term.target })}
            aria-label={`编辑 ${term.source}`}
          >
            <PencilIcon className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hover:bg-red-50 hover:text-red-600"
            onClick={() => onRemove(term.id)}
            aria-label={`删除 ${term.source}`}
          >
            <Trash2Icon className="h-3.5 w-3.5" />
          </Button>
        </div>
      </td>
    </tr>
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
