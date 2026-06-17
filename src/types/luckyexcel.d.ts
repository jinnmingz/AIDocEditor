declare module "luckyexcel" {
  type LuckyExportJson = {
    sheets?: unknown[];
    info?: {
      name?: string;
      creator?: string;
    };
  };

  type LuckyExcelStatic = {
    transformExcelToLucky: (
      excelFile: File | ArrayBuffer,
      callBack: (exportJson: LuckyExportJson, luckysheetfile?: string) => void,
    ) => void;
    transformExcelToLuckyByUrl: (
      url: string,
      name: string,
      callBack: (exportJson: LuckyExportJson, luckysheetfile?: string) => void,
    ) => void;
  };

  const LuckyExcel: LuckyExcelStatic;
  export default LuckyExcel;
}
