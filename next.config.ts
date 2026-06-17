import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@fortune-sheet/react",
    "@fortune-sheet/core",
    "luckyexcel",
    "@eigenpal/docx-editor-react",
    "@eigenpal/docx-editor-core",
    "@eigenpal/docx-editor-i18n",
    "@eigenpal/docx-editor-agents",
  ],
};

export default nextConfig;
