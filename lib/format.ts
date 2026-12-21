import type { AppRequest, DecisionEntry, Kategori } from "./types";

export function formatRupiah(nominal: number): string {
  return "Rp " + Math.round(Number(nominal) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Format tanggal ISO (YYYY-MM-DD) ke 21/12/2026. */
export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export function romanMonth(iso: string): string {
  const m = Number(iso.slice(5, 7));
  return ROMAN[Math.max(0, Math.min(11, m - 1))] ?? "I";
}

/** Nomor form: XXXXX/UAS/RMB.V/YY (Reimburse) atau XXXXX/UAS/RAB.V/YY (Budgeting). */
export function formatNomor(urut: number, kategori: Kategori, dateIso: string): string {
  const kode = kategori === "Reimburse" ? "RMB" : "RAB";
  return `${String(urut).padStart(5, "0")}/UAS/${kode}.${romanMonth(dateIso)}/${dateIso.slice(2, 4)}`;
}

/** Placeholder saat form masih terbuka: [Otomatis]/UAS/RMB.V/26 */
export function nomorPlaceholder(kategori: Kategori, dateIso: string): string {
  return `[Otomatis]/UAS/${kategori === "Reimburse" ? "RMB" : "RAB"}.${romanMonth(dateIso)}/${dateIso.slice(2, 4)}`;
}

/** Tanggal hari ini menurut WIB (UTC+7), format YYYY-MM-DD. */
export function todayWib(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

/** "18/12/2026 - 13:06 WIB" dari waktu ISO/UTC. */
export function formatWibDateTime(input: string | Date): string {
  const d = new Date(input);
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const yy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mi = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yy} - ${hh}:${mi} WIB`;
}

export function pdfFileName(nomor: string): string {
  return `${nomor.replace(/\//g, "-")}.pdf`;
}

export function watermarkOf(r: Pick<AppRequest, "status" | "history">): "rejected" | "resubmitted" | null {
  if (r.status === "rejected") return "rejected";
  const last: DecisionEntry | undefined = r.history[r.history.length - 1];
  if (last?.action === "resubmit") return "resubmitted";
  return null;
}

/** Langkah progress untuk UI Progress Indicators di dashboard user. */
export type ProgressStep = {
  label: string;
  state: "done" | "current" | "todo" | "error";
};

export function progressSteps(r: Pick<AppRequest, "status" | "rejectedBy">): ProgressStep[] {
  const order = ["Pengajuan", "Approval HRD", "Approval Finance", "Bukti Transfer", "Selesai"];
  let current = 0;
  let error = false;
  switch (r.status) {
    case "pending_hrd":
      current = 1;
      break;
    case "pending_finance":
      current = 2;
      break;
    case "approved_finance":
      current = 3;
      break;
    case "done":
      current = 5;
      break;
    case "rejected":
      current = r.rejectedBy === "HRD" ? 1 : r.rejectedBy === "Finance" ? 2 : 1;
      error = true;
      break;
  }
  return order.map((label, i) => {
    if (error && i === current) return { label, state: "error" };
    if (i < current) return { label, state: "done" };
    if (i === current) return { label, state: "current" };
    return { label, state: "todo" };
  });
}
