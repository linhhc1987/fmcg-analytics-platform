import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { importSalesFile } from "@/lib/api";
import {
  ACCEPTED_EXTENSIONS,
  MAX_FILE_BYTES,
  PREVIEW_ROW_LIMIT,
  isAcceptedSpreadsheet,
  parseSpreadsheet,
  type SpreadsheetPreview,
} from "@/lib/parse-spreadsheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/data-import")({
  head: () => ({
    meta: [
      { title: "Nạp dữ liệu bán hàng — FMCG Analytics" },
      {
        name: "description",
        content: "Kéo thả file Excel hoặc CSV để nạp dữ liệu bán hàng vào kho phân tích FMCG.",
      },
      { property: "og:title", content: "Nạp dữ liệu bán hàng — FMCG Analytics" },
      {
        property: "og:description",
        content: "Tải lên file Excel/CSV doanh số nhà phân phối và đưa vào quy trình phân tích tự động.",
      },
    ],
  }),
  component: DataImportPage,
});

type ImportStatus = "idle" | "parsing" | "ready" | "uploading" | "success" | "error";

function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function DataImportPage() {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<SpreadsheetPreview | null>(null);
  const [status, setStatus] = useState<ImportStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const resetSelection = () => {
    setFile(null);
    setPreview(null);
    setStatus("idle");
    setMessage(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const loadFile = async (nextFile: File | undefined) => {
    if (!nextFile) return;

    if (!isAcceptedSpreadsheet(nextFile)) {
      setStatus("error");
      setMessage("Chỉ hỗ trợ file .csv, .xls, .xlsx.");
      toast.error("Định dạng file không hợp lệ");
      return;
    }

    if (nextFile.size > MAX_FILE_BYTES) {
      setStatus("error");
      setMessage("File vượt quá 50MB.");
      toast.error("File quá lớn");
      return;
    }

    setFile(nextFile);
    setPreview(null);
    setStatus("parsing");
    setMessage(null);

    try {
      const parsed = await parseSpreadsheet(nextFile);
      setPreview(parsed);
      setStatus("ready");
    } catch (error) {
      const text = error instanceof Error ? error.message : "Không đọc được file.";
      setStatus("error");
      setMessage(text);
      toast.error(text);
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || status === "uploading") return;

    setStatus("uploading");
    setMessage(null);

    try {
      const result = await importSalesFile(file);
      setStatus("success");
      setMessage(result.message);
      toast.success(result.message);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Nạp dữ liệu thất bại.";
      setStatus("error");
      setMessage(text);
      toast.error(text);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Data ingestion</p>
        <h1 className="mt-1 text-3xl font-semibold">Nạp dữ liệu</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chọn hoặc kéo thả file Excel/CSV, xem trước dữ liệu rồi nạp vào OLAP Engine.
        </p>
      </header>

      <form className="space-y-6" onSubmit={onSubmit}>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void loadFile(e.dataTransfer.files[0]);
          }}
          className={`flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-12 text-center transition-colors ${
            dragging ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/60"
          }`}
        >
          <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <UploadCloud className="size-7" />
          </div>
          <p className="font-display text-lg font-semibold">Kéo & thả file vào đây</p>
          <p className="text-sm text-muted-foreground">Hỗ trợ .csv, .xls, .xlsx — tối đa 50MB mỗi file</p>
          <Button type="button" variant="secondary" className="mt-2" onClick={() => inputRef.current?.click()}>
            Chọn file từ máy
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS.join(",")}
            className="hidden"
            onChange={(e) => {
              void loadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        {file && (
          <Card className="surface-panel border-border/60">
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="flex min-w-0 items-start gap-3">
                <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <CardTitle className="truncate text-base">{file.name}</CardTitle>
                  <CardDescription>
                    {formatBytes(file.size)}
                    {preview ? ` · ${preview.totalRows} dòng · sheet ${preview.sheetName}` : ""}
                  </CardDescription>
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={resetSelection} aria-label="Bỏ file">
                <X className="size-4" />
              </Button>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              {status === "parsing" && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Đang đọc file để xem trước...
                </p>
              )}
              <Button type="submit" disabled={!preview || status === "uploading" || status === "parsing"}>
                {status === "uploading" && <Loader2 className="size-4 animate-spin" />}
                Nạp vào hệ thống
              </Button>
            </CardContent>
          </Card>
        )}

        {status === "success" && message && (
          <Alert className="border-success/40 bg-success/10 text-success">
            <CheckCircle2 className="size-4" />
            <AlertTitle>Nạp thành công</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        {status === "error" && message && (
          <Alert variant="destructive">
            <XCircle className="size-4" />
            <AlertTitle>Không nạp được dữ liệu</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <Card className="surface-panel border-border/60">
          <CardHeader>
            <CardTitle className="text-base">Xem trước dữ liệu</CardTitle>
            <CardDescription>
              {preview
                ? `Hiển thị ${Math.min(preview.rows.length, PREVIEW_ROW_LIMIT)} / ${preview.totalRows} dòng đầu tiên trước khi nạp.`
                : "Chọn file Excel hoặc CSV để xem bảng dữ liệu tại đây."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {status === "parsing" && (
              <p className="text-sm text-muted-foreground">Đang phân tích file...</p>
            )}
            {!preview && status !== "parsing" && (
              <p className="text-sm text-muted-foreground">Chưa có dữ liệu xem trước.</p>
            )}
            {preview && (
              <div className="max-h-[420px] overflow-auto rounded-xl border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {preview.headers.map((header, index) => (
                        <TableHead key={`${header}-${index}`} className="whitespace-nowrap">
                          {header}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((row, rowIndex) => (
                      <TableRow key={`row-${rowIndex}`}>
                        {row.map((cell, cellIndex) => (
                          <TableCell key={`${rowIndex}-${cellIndex}`} className="max-w-56 truncate whitespace-nowrap">
                            {cell}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
