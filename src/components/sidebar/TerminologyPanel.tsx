"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightIcon, BookOpenIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDocumentWorkspaceStore } from "@/stores/useDocumentWorkspaceStore";
import { useTerminologyStore } from "@/stores/useTerminologyStore";

export function TerminologyPanel() {
  const router = useRouter();
  const terms = useTerminologyStore((state) => state.terms);
  const addTerm = useTerminologyStore((state) => state.addTerm);
  const requestSnapshot = useDocumentWorkspaceStore((state) => state.requestSnapshot);

  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [navigating, setNavigating] = useState(false);

  const handleAdd = () => {
    const result = addTerm(source, target);
    if (result === "invalid") return;
    setSource("");
    setTarget("");
  };

  const handleOpenManager = async () => {
    setNavigating(true);
    try {
      await requestSnapshot({ syncMemory: true });
      router.push("/terminology");
    } finally {
      setNavigating(false);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpenIcon className="h-4 w-4 text-[var(--color-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">本地术语库</h3>
          </div>
          <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
            快捷添加术语对照，AI 翻译时将优先遵循这些映射。
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--color-accent-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-accent)]">
          {terms.length} 条
        </span>
      </div>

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

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full gap-1.5"
        disabled={navigating}
        onClick={() => void handleOpenManager()}
      >
        {navigating ? (
          <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ArrowRightIcon className="h-3.5 w-3.5" />
        )}
        {navigating ? "保存工作区…" : "管理术语库"}
      </Button>
    </section>
  );
}
