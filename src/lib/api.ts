const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

export type ImportResponse = {
  status: string;
  message: string;
  file_processed?: string;
};

function parseErrorDetail(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "Không thể nạp dữ liệu.";
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => (typeof item === "object" && item && "msg" in item ? String(item.msg) : String(item)))
      .join("; ");
  }
  if (typeof (payload as { message?: unknown }).message === "string") {
    return (payload as { message: string }).message;
  }
  return "Không thể nạp dữ liệu.";
}

export async function importSalesFile(file: File): Promise<ImportResponse> {
  const body = new FormData();
  body.append("file", file);

  const response = await fetch(`${API_BASE}/api/v1/import`, {
    method: "POST",
    body,
  });

  const payload = (await response.json().catch(() => null)) as ImportResponse | null;

  if (!response.ok) {
    throw new Error(parseErrorDetail(payload));
  }

  if (!payload) {
    throw new Error("Máy chủ không trả về kết quả hợp lệ.");
  }

  return payload;
}
