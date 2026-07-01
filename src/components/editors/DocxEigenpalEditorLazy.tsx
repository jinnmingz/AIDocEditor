"use client";

import dynamic from "next/dynamic";

export const DocxEigenpalEditorLazy = dynamic(
  () => import("./DocxEigenpalEditor").then((module) => module.DocxEigenpalEditor),
  {
    ssr: false,
    loading: () => null,
  },
);
