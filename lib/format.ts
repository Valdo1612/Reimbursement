import type { AppRequest, DecisionEntry, Kategori } from "./types";

export function formatRupiah(nominal: number): string {
  return "Rp " + Math.round(Number(nominal) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Angka nominal tanpa awalan Rp, dengan akhiran ,- (contoh: 100.000,-). */
export function formatAngkaRupiah(nominal: number): string {
  return Math.round(Number(nominal) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".") + ",-";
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

/**
 * Waktu lokal perangkat saat ini dalam format ISO 8601 lengkap dengan offset zona waktu.
 * Contoh: 2026-12-22T10:15:30+07:00
 */
export function localIsoNow(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

const LOCAL_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Validasi ISO 8601 dengan offset. Mengembalikan true bila format dan tanggal valid. */
export function isValidLocalIso(value: unknown): value is string {
  if (typeof value !== "string" || !LOCAL_ISO_RE.test(value)) return false;
  const t = Date.parse(value);
  return Number.isFinite(t);
}

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

type ParsedLocal = {
  day: number;
  month: number;
  year: number;
  hour: number;
  minute: number;
  second: number;
  offsetMinutes: number;
};

function parseLocalParts(input: string | Date): ParsedLocal {
  if (typeof input === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(input);
    if (m) {
      let offsetMinutes = 7 * 60;
      if (m[7] && m[7] !== "Z") {
        const om = /^([+-])(\d{2}):(\d{2})$/.exec(m[7]);
        if (om) offsetMinutes = (om[1] === "-" ? -1 : 1) * (Number(om[2]) * 60 + Number(om[3]));
      } else if (m[7] === "Z") {
        offsetMinutes = 0;
      }
      return {
        day: Number(m[3]),
        month: Number(m[2]),
        year: Number(m[1]),
        hour: Number(m[4]),
        minute: Number(m[5]),
        second: Number(m[6]),
        offsetMinutes,
      };
    }
  }
  // Fallback: Date biasa → tampilkan dalam WIB (UTC+7).
  const d = input instanceof Date ? input : new Date(input);
  const wib = new Date((Number.isFinite(d.getTime()) ? d.getTime() : Date.now()) + 7 * 60 * 60 * 1000);
  return {
    day: wib.getUTCDate(),
    month: wib.getUTCMonth() + 1,
    year: wib.getUTCFullYear(),
    hour: wib.getUTCHours(),
    minute: wib.getUTCMinutes(),
    second: wib.getUTCSeconds(),
    offsetMinutes: 7 * 60,
  };
}

/** "22 Desember 2026" dari waktu lokal ISO 8601 (offset dipertahankan apa adanya). */
export function formatLocalDateId(input: string | Date): string {
  const p = parseLocalParts(input);
  return `${p.day} ${BULAN[Math.max(0, Math.min(11, p.month - 1))]} ${p.year}`;
}

function zoneLabel(offsetMinutes: number): string {
  if (offsetMinutes === 420) return "WIB";
  if (offsetMinutes === 480) return "WITA";
  if (offsetMinutes === 540) return "WIT";
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** "10:15:30 WIB" dari waktu lokal ISO 8601 (offset dipertahankan apa adanya). */
export function formatLocalTimeId(input: string | Date): string {
  const p = parseLocalParts(input);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)} ${zoneLabel(p.offsetMinutes)}`;
}

/** "22 Desember 2026, 10:15:30 WIB" untuk tampilan daftar/dashboard. */
export function formatLocalDateTime(input: string | Date): string {
  return `${formatLocalDateId(input)}, ${formatLocalTimeId(input)}`;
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

export function watermarkOf(
  r: Pick<AppRequest, "status" | "history" | "kategori" | "buktiTransferFileId">,
): "rejected" | "resubmitted" | "proof_required" | "paid" | null {
  if (r.status === "rejected") return "rejected";
  const last: DecisionEntry | undefined = r.history[r.history.length - 1];
  if (last?.action === "resubmit") return "resubmitted";
  if (r.kategori === "Budgeting" && r.status === "pending_proof") return "proof_required";
  if (r.kategori === "Reimburse" && r.status === "done" && r.buktiTransferFileId) return "paid";
  return null;
}

/** Langkah progress untuk UI Progress Indicators di dashboard user. */
export type ProgressStep = {
  label: string;
  state: "done" | "current" | "todo" | "error";
};

export function progressSteps(
  r: Pick<AppRequest, "status" | "rejectedBy" | "kategori">,
): ProgressStep[] {
  const order =
    r.kategori === "Budgeting"
      ? [
          "Pengajuan",
          "Pengajuan Budgeting",
          "Pending - Bukti Pengeluaran Budgeting",
          "Proof Confirmed",
          "Selesai",
        ]
      : ["Pengajuan", "Approval HRD", "Approval Finance", "Bukti Transfer", "Selesai"];
  let current = 0;
  let error = false;
  switch (r.status) {
    case "pending_hrd":
      current = 1;
      break;
    case "pending_finance":
      current = r.kategori === "Budgeting" ? 1 : 2;
      break;
    case "approved_finance":
      current = r.kategori === "Budgeting" ? 2 : 3;
      break;
    case "pending_proof":
      current = 2;
      break;
    case "proof_uploaded":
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
