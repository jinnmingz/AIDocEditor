"use client";

import { useState } from "react";
import { BookOpenIcon, PlusIcon, Trash2Icon } from "lucide-react";
import type { TermEntry } from "@/lib/terminology/types";
import { Button } from "@/components/ui/button";

type TerminologyPanelProps = {
  terms: TermEntry[];
  onChange: (terms: TermEntry[]) => void;
};

function createTermId() {
  return `term-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function TerminologyPanel({ terms, onChange }: TerminologyPanelProps) {
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");

  const handleAdd = () => {
    const trimmedSource = source.trim();
    const trimmedTarget = target.trim();
    if (!trimmedSource || !trimmedTarget) return;

    onChange([
      ...terms,
      {
        id: createTermId(),
        source: trimmedSource,
        target: trimmedTarget,
      },
    ]);
    setSource("");
    setTarget("");
  };

  const handleRemove = (id: string) => {
    onChange(terms.filter((term) => term.id !== id));
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <BookOpenIcon className="h-4 w-4 text-[var(--color-accent)]" />
        <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">本地术语库</h3>
      </div>
      <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
        快捷添加术语对照，AI 翻译时将优先遵循这些映射。
      </p>

      <div className="space-y-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-background)] p-3">
        <div className="grid grid-cols-2 gap-2">
          <input
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="原文，如 Wuxia"
            className="h-8 rounded-md border border-[var(--color-border)] bg-white px-2.5 text-xs outline-none focus:border-[var(--color-accent-ring)]"
          />
          <input
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="译文，如 武侠"
            className="h-8 rounded-md border border-[var(--color-border)] bg-white px-2.5 text-xs outline-none focus:border-[var(--color-accent-ring)]"
            onKeyDown={(event) => {
              if (event.key === "Enter") handleAdd();
            }}
          />
        </div>
        <Button type="button" size="sm" className="w-full gap-1.5" onClick={handleAdd}>
          <PlusIcon className="h-3.5 w-3.5" />
          添加术语
        </Button>
      </div>

      <div className="space-y-1.5">
        {terms.length === 0 ? (
          <p className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-text-muted)]">
            暂无术语，添加后将应用于 AI 翻译
          </p>
        ) : (
          terms.map((term) => (
            <div
              key={term.id}
              className="group flex items-center justify-between gap-2 rounded-md border border-[var(--color-border-subtle)] bg-white px-2.5 py-2"
            >
              <p className="min-w-0 truncate text-xs text-[var(--color-text-secondary)]">
                <span className="font-medium text-[var(--color-text-primary)]">{term.source}</span>
                <span className="mx-1.5 text-[var(--color-text-muted)]">→</span>
                <span>{term.target}</span>
              </p>
              <button
                type="button"
                onClick={() => handleRemove(term.id)}
                className="shrink-0 rounded p-1 text-[var(--color-text-muted)] opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                aria-label={`删除 ${term.source}`}
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
