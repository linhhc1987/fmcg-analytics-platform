import * as XLSX from "xlsx";

export const ACCEPTED_EXTENSIONS = [".csv", ".xls", ".xlsx"] as const;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const PREVIEW_ROW_LIMIT = 50;

export type SpreadsheetPreview = {
  headers: string[];
  rows: string[][];
  totalRows: number;
  sheetName: string;
};

export function isAcceptedSpreadsheet(file: File): boolean {
  const name = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export function parseSpreadsheet(file: File): Promise<SpreadsheetPreview> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file."));
    reader.onload = () => {
      try {
        const data = new Uint8Array(reader.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array", raw: false });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          reject(new Error("File không có sheet dữ liệu."));
          return;
        }
        const sheet = workbook.Sheets[sheetName];
        const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
          header: 1,
          defval: "",
          blankrows: false,
          raw: false,
        });

        if (matrix.length === 0) {
          reject(new Error("File không có dữ liệu để xem trước."));
          return;
        }

        const headerRow = matrix[0] ?? [];
        const headers = headerRow.map((cell, index) => {
          const label = String(cell ?? "").trim();
          return label || `Cột ${index + 1}`;
        });

        const dataRows = matrix.slice(1);
        const rows = dataRows.slice(0, PREVIEW_ROW_LIMIT).map((row) =>
          headers.map((_, index) => {
            const value = row[index];
            return value === null || value === undefined ? "" : String(value);
          }),
        );

        resolve({
          headers,
          rows,
          totalRows: dataRows.length,
          sheetName,
        });
      } catch {
        reject(new Error("Không phân tích được file Excel/CSV."));
      }
    };
    reader.readAsArrayBuffer(file);
  });
}
