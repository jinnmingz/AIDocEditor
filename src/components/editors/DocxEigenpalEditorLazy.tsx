"use client";

import dynamic from "next/dynamic";

export const DocxEigenpalEditorLazy = dynamic(
  () => import("./DocxEigenpalEditor").then((module) => module.DocxEigenpalEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">
        正在加载 Word 编辑器…
      </div>
    ),
  },
);
