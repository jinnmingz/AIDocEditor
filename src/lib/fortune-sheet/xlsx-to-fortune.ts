import type { Sheet } from "@fortune-sheet/core";

export type FortuneImportResult = {
  sheets: Sheet[];
  name?: string;
};

export async function parseXlsxToFortuneSheets(file: File): Promise<FortuneImportResult> {
  const LuckyExcel = (await import("luckyexcel")).default;

  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error("Excel 解析超时，请稍后重试"));
    }, 60_000);

    try {
      LuckyExcel.transformExcelToLucky(file, (exportJson) => {
        window.clearTimeout(timeoutId);

        const sheets = exportJson.sheets as Sheet[] | undefined;
        if (!sheets?.length) {
          reject(new Error("未能解析 Excel 内容，请确认文件为有效的 .xlsx"));
          return;
        }

        resolve({
          sheets,
          name: exportJson.info?.name,
        });
      });
    } catch (error) {
      window.clearTimeout(timeoutId);
      reject(error instanceof Error ? error : new Error("Excel 解析失败"));
    }
  });
}
