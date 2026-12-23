import "server-only";
import type { ItemInput, UploadedFile } from "./workflow";

const MAX_BUKTI = 4 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];

export async function toUploadedFile(file: File): Promise<UploadedFile> {
  const buf = Buffer.from(await file.arrayBuffer());
  return { name: file.name || "file", mime: file.type || "application/octet-stream", data: buf };
}

/** Ambil satu file opsional dari FormData (mis. flayer event Budgeting). */
export async function parseOptionalFile(fd: FormData, field: string): Promise<{ file?: UploadedFile | null; error?: string }> {
  const f = fd.get(field);
  if (!f || typeof f === "string" || f.size === 0) return { file: null };
  if (!isAllowedBukti(f)) {
    return { error: "File harus berupa JPG/JPEG/PNG/PDF dan maksimal 4 MB." };
  }
  return { file: await toUploadedFile(f) };
}

export function isAllowedBukti(file: File): boolean {
  const okMime = ALLOWED.includes(file.type) || /\.(jpe?g|png|pdf)$/i.test(file.name);
  return okMime && file.size <= MAX_BUKTI;
}

/** Parse field `items` (JSON) + file `bukti_<index>` dari FormData pengajuan. */
export async function parseItemsFromForm(fd: FormData): Promise<{ items?: ItemInput[]; error?: string }> {
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("items") || "[]"));
  } catch {
    return { error: "Data item tidak valid." };
  }
  if (!Array.isArray(raw) || raw.length === 0) return { error: "Isi minimal 1 baris pengeluaran." };
  if (raw.length > 10) return { error: "Maksimal 10 baris pengeluaran sesuai form." };
  const items: ItemInput[] = [];
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i] as Record<string, unknown>;
    const tanggal = String(r.tanggal || "");
    const jenis = String(r.jenis || "").trim();
    const deskripsi = String(r.deskripsi || "").trim();
    const qty = Math.round(Number(r.qty));
    const satuan = Math.round(Number(r.satuan));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return { error: `Baris ${i + 1}: tanggal tidak valid.` };
    if (!jenis) return { error: `Baris ${i + 1}: jenis pengeluaran wajib diisi.` };
    if (!deskripsi) return { error: `Baris ${i + 1}: deskripsi wajib diisi.` };
    if (!Number.isFinite(qty) || qty < 1) return { error: `Baris ${i + 1}: qty minimal 1.` };
    if (!Number.isFinite(satuan) || satuan < 1) return { error: `Baris ${i + 1}: nominal harus lebih dari 0.` };
    const nominal = qty * satuan;
    const f = fd.get(`bukti_${i}`);
    let file: UploadedFile | null = null;
    if (f && typeof f !== "string" && f.size > 0) {
      if (!isAllowedBukti(f)) {
        return { error: `Baris ${i + 1}: bukti harus JPG/PNG/PDF dan maksimal 4 MB.` };
      }
      file = await toUploadedFile(f);
    }
    const buktiNama = String(r.buktiNama || "").trim() || null;
    const existingBuktiFileId = typeof r.buktiFileId === "string" && r.buktiFileId ? r.buktiFileId : null;
    items.push({ tanggal, jenis, deskripsi, qty, satuan, nominal, buktiNama, file, existingBuktiFileId });
  }
  return { items };
}
