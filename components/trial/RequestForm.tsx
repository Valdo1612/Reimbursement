"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import {
  ENTERTAINMENT_DETAIL,
  formatRupiah,
  formatTanggal,
  JENIS_PENGELUARAN,
  LAINNYA,
  nomorPlaceholder,
  TANPA_BUKTI,
  today,
  TRANSPORT_DETAIL,
  type Kategori,
  type RequestItem,
  type TrialRequest,
  type TrialUser,
} from "@/lib/demo";

export type NewRequestDraft = {
  kategori: Kategori;
  keperluan: string;
  nik?: string;
  tanggalPengeluaran?: string;
  items: RequestItem[];
};

type Row = {
  id: string;
  tanggal: string;
  jenis: string;
  detail: string;
  deskripsi: string;
  qty: string;
  satuan: string;
  bukti: string;
};

let rowSeq = 0;
function emptyRow(): Row {
  rowSeq += 1;
  return {
    id: `row-${Date.now()}-${rowSeq}`,
    tanggal: today(),
    jenis: "",
    detail: "",
    deskripsi: "",
    qty: "1",
    satuan: "",
    bukti: "",
  };
}

/** Baris form dari pengajuan yang sudah ada (mode edit). */
function rowsFromRequest(r: TrialRequest): Row[] {
  if (!r.items?.length) {
    // Data lama tanpa rincian baris: buat 1 baris dari data pengajuan supaya bisa diedit.
    return [
      {
        id: `row-init-${r.id}`,
        tanggal: r.tanggalPengeluaran || r.tanggal,
        jenis: LAINNYA,
        detail: "",
        deskripsi: r.keperluan,
        qty: "1",
        satuan: String(r.nominal),
        bukti: "",
      },
    ];
  }
  return r.items.map((it, i) => {
    let detail = "";
    let deskripsi = it.deskripsi;
    if (it.jenis === "Transport" || it.jenis === "Entertainment") {
      const list: readonly string[] = it.jenis === "Transport" ? TRANSPORT_DETAIL : ENTERTAINMENT_DETAIL;
      if (list.includes(it.deskripsi)) {
        detail = it.deskripsi;
        deskripsi = "";
      } else {
        detail = LAINNYA;
      }
    }
    return {
      id: it.id || `row-init-${i}`,
      tanggal: it.tanggal,
      jenis: it.jenis,
      detail,
      deskripsi,
      qty: String(it.qty),
      satuan: String(it.satuan),
      bukti: it.bukti && it.bukti !== TANPA_BUKTI ? it.bukti : "",
    };
  });
}

function rowNominal(r: Row): number {
  const qty = Number(r.qty);
  const satuan = Number(r.satuan);
  if (!Number.isFinite(qty) || !Number.isFinite(satuan) || qty <= 0 || satuan <= 0) return 0;
  return qty * satuan;
}

/** Deskripsi final yang dipakai untuk baris ini. */
function rowDeskripsi(r: Row): string {
  if (r.jenis === "Transport" || r.jenis === "Entertainment") {
    return r.detail === LAINNYA ? r.deskripsi.trim() : r.detail;
  }
  return r.deskripsi.trim();
}

function rowValid(r: Row): boolean {
  if (!r.jenis) return false;
  if (!rowDeskripsi(r)) return false;
  if (!r.tanggal) return false;
  return rowNominal(r) > 0;
}

function rowFilled(r: Row): boolean {
  return Boolean(r.jenis || r.detail || r.deskripsi.trim() || Number(r.satuan) > 0 || r.bukti);
}

const inputCls = "field py-2 text-sm";
const labelCls = "mb-1 block text-[11px] font-medium text-white/60";

export default function RequestForm({
  kategori,
  user,
  initial,
  onCancel,
  onSubmit,
}: {
  kategori: Kategori;
  user: TrialUser;
  /** Bila diisi, form dipakai untuk meng-edit pengajuan yang sudah ada. */
  initial?: TrialRequest;
  onCancel: () => void;
  onSubmit: (draft: NewRequestDraft) => void;
}) {
  const editing = Boolean(initial);
  const [keperluan, setKeperluan] = useState(initial?.keperluan ?? "");
  const [nik, setNik] = useState(initial?.nik ?? "");
  const [tanggalPengeluaran, setTanggalPengeluaran] = useState(
    initial?.tanggalPengeluaran ?? "",
  );
  const [rows, setRows] = useState<Row[]>(() =>
    initial ? rowsFromRequest(initial) : [emptyRow(), emptyRow(), emptyRow()],
  );
  const [error, setError] = useState<string | null>(null);

  const judulPdf =
    kategori === "Reimburse"
      ? "FORM PENGAJUAN REIMBURSEMENT KARYAWAN"
      : "FORM PENGAJUAN BUDGETING EVENT KARYAWAN";
  const nomor = useMemo(
    () => initial?.no ?? nomorPlaceholder(kategori, today()),
    [initial, kategori],
  );
  const total = rows.reduce((sum, r) => sum + rowNominal(r), 0);

  function updateRow(id: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setError(null);
  }

  function handleBukti(id: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      updateRow(id, { bukti: "" });
      return;
    }
    const okType =
      file.type.startsWith("image/") ||
      file.type === "application/pdf" ||
      /\.(jpe?g|png|webp|pdf)$/i.test(file.name);
    if (!okType) {
      setError("Bukti harus berupa gambar (JPG/PNG) atau PDF.");
      e.target.value = "";
      return;
    }
    updateRow(id, { bukti: file.name });
  }

  function collectItems(): RequestItem[] | null {
    const filled = rows.filter(rowFilled);
    if (filled.length === 0) {
      setError("Isi minimal 1 baris pengeluaran.");
      return null;
    }
    const bad = filled.findIndex((r) => !rowValid(r));
    if (bad >= 0) {
      setError(
        `Baris ke-${bad + 1} belum lengkap: pilih jenis, isi deskripsi, tanggal, qty, dan nominal/harga satuan.`,
      );
      return null;
    }
    return filled.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      jenis: r.jenis,
      deskripsi: rowDeskripsi(r),
      qty: Number(r.qty),
      satuan: Number(r.satuan),
      nominal: rowNominal(r),
      bukti: r.bukti || TANPA_BUKTI,
    }));
  }

  function buildDraft(): NewRequestDraft | null {
    setError(null);
    if (!keperluan.trim()) {
      setError("Keperluan wajib diisi.");
      return null;
    }
    const items = collectItems();
    if (!items) return null;
    return {
      kategori,
      keperluan: keperluan.trim(),
      nik: nik.trim() || undefined,
      tanggalPengeluaran: tanggalPengeluaran || undefined,
      items,
    };
  }

  function handleShowPdf() {
    const draft = buildDraft();
    if (!draft) return;
    const html = buildPreviewHtml({ draft, user, nomor, judulPdf });
    const win = window.open("", "_blank", "width=1100,height=800");
    if (!win) {
      setError("Popup diblokir browser. Izinkan popup untuk melihat pratinjau PDF.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function handleSubmit() {
    const draft = buildDraft();
    if (!draft) return;
    onSubmit(draft);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 px-3 py-8 backdrop-blur-sm sm:px-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-form-title"
    >
      <div className="glass-strong my-auto w-full max-w-4xl rounded-3xl p-5 shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.2em] text-gold-soft/80 uppercase">
              {editing
                ? "Edit Pengajuan · "
                : kategori === "Reimburse"
                  ? "Jalur 1 · Reimburse"
                  : "Jalur 2 · Budgeting"}
              {editing ? kategori : null}
            </p>
            <h2 id="request-form-title" className="mt-1 font-display text-xl font-bold sm:text-2xl">
              {judulPdf}
            </h2>
            <p className="mt-1 font-mono text-xs text-gold-soft">{nomor}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup form pengajuan"
            className="rounded-full border border-gold/25 px-3 py-1.5 text-xs text-gold-soft transition-colors hover:border-gold/60"
          >
            Tutup
          </button>
        </div>

        <p className="mt-4 rounded-xl border border-gold/15 bg-gold/[0.05] px-3 py-2 text-[11px] leading-relaxed text-white/55">
          {editing
            ? "Nomor form tetap. Perubahan disimpan saat tombol Simpan Perubahan ditekan. Bila pengajuan berstatus ditolak, status kembali menjadi PENDING."
            : "Nomor form resmi dibuat otomatis saat tombol Submit ditekan. Mode trial: nomor dibuat di browser."}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>a1 · Nama Karyawan (dari Profil)</label>
            <input className={inputCls} value={user.nama} readOnly aria-readonly="true" />
          </div>
          <div>
            <label className={labelCls}>a2 · Divisi/Department (dari Profil)</label>
            <input className={inputCls} value={user.division} readOnly aria-readonly="true" />
          </div>
          <div>
            <label htmlFor="rf-keperluan" className={labelCls}>
              a3 · Keperluan <span className="text-red-400">*</span>
            </label>
            <input
              id="rf-keperluan"
              className={inputCls}
              value={keperluan}
              onChange={(e) => setKeperluan(e.target.value)}
              placeholder="Contoh: Kunjungan klien Jakarta"
            />
          </div>
          <div>
            <label htmlFor="rf-nik" className={labelCls}>
              a4 · NIK (tidak wajib)
            </label>
            <input
              id="rf-nik"
              className={inputCls}
              value={nik}
              onChange={(e) => setNik(e.target.value)}
              placeholder="Opsional"
            />
          </div>
          <div>
            <label className={labelCls}>a5 · Tanggal Pengajuan (hari ini)</label>
            <input className={inputCls} value={formatTanggal(today())} readOnly aria-readonly="true" />
          </div>
          <div>
            <label htmlFor="rf-tgl-pengeluaran" className={labelCls}>
              a6 · Tanggal Pengeluaran
            </label>
            <input
              id="rf-tgl-pengeluaran"
              type="date"
              className={`${inputCls} [color-scheme:dark]`}
              value={tanggalPengeluaran}
              onChange={(e) => setTanggalPengeluaran(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold">Rincian Pengeluaran (b1–b6)</h3>
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, emptyRow()])}
              className="btn-ghost px-3 py-1.5 text-xs"
            >
              + Tambah Baris
            </button>
          </div>

          <div className="mt-3 space-y-3">
            {rows.map((r, idx) => {
              const needsSelect =
                r.jenis === "Transport" || r.jenis === "Entertainment";
              const detailOptions =
                r.jenis === "Transport" ? TRANSPORT_DETAIL : ENTERTAINMENT_DETAIL;
              const freeText = !needsSelect || r.detail === LAINNYA || !r.detail;
              const nominal = rowNominal(r);
              return (
                <div
                  key={r.id}
                  className="rounded-2xl border border-gold/10 bg-white/[0.025] p-3 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold tracking-wider text-gold-soft/80 uppercase">
                      Baris {idx + 1}
                    </p>
                    {rows.length > 1 && !rowFilled(r) ? (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                        className="text-[11px] text-white/40 transition-colors hover:text-red-300"
                      >
                        Hapus baris
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-3">
                      <label className={labelCls}>b1 · Tanggal</label>
                      <input
                        type="date"
                        className={`${inputCls} [color-scheme:dark]`}
                        value={r.tanggal}
                        onChange={(e) => updateRow(r.id, { tanggal: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>
                        b2 · Jenis Pengeluaran <span className="text-red-400">*</span>
                      </label>
                      <select
                        className={`${inputCls} [&>option]:bg-ink-2 [&>option]:text-white`}
                        value={r.jenis}
                        onChange={(e) =>
                          updateRow(r.id, { jenis: e.target.value, detail: "", deskripsi: "" })
                        }
                      >
                        <option value="">Pilih jenis</option>
                        {JENIS_PENGELUARAN.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                        <option value={LAINNYA}>{LAINNYA}</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      {needsSelect ? (
                        <>
                          <label className={labelCls}>
                            {r.jenis === "Transport" ? "Jenis Transport" : "Tempat Entertainment"}{" "}
                            <span className="text-red-400">*</span>
                          </label>
                          <select
                            className={`${inputCls} [&>option]:bg-ink-2 [&>option]:text-white`}
                            value={r.detail}
                            onChange={(e) => updateRow(r.id, { detail: e.target.value })}
                          >
                            <option value="">Pilih</option>
                            {detailOptions.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                            <option value={LAINNYA}>{LAINNYA}</option>
                          </select>
                        </>
                      ) : (
                        <>
                          <label className={labelCls}>Jenis (dari pilihan b2)</label>
                          <input className={inputCls} value={r.jenis || "-"} readOnly aria-readonly="true" />
                        </>
                      )}
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelCls}>
                        b4 · Qty <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        className={inputCls}
                        value={r.qty}
                        onChange={(e) => updateRow(r.id, { qty: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-12">
                      <label className={labelCls}>
                        b3 · Deskripsi{" "}
                        {freeText ? <span className="text-red-400">*</span> : (
                          <span className="text-white/35">(otomatis dari pilihan)</span>
                        )}
                      </label>
                      {freeText ? (
                        <input
                          className={inputCls}
                          value={r.deskripsi}
                          onChange={(e) => updateRow(r.id, { deskripsi: e.target.value })}
                          placeholder={
                            r.jenis === "Konsumsi"
                              ? "Eq: Makan dan minum bersama Client di Rumah Makan Padang"
                              : r.jenis === "Green Fee"
                                ? "Eq: Event APJII Cup 23 Januari 2026"
                                : r.jenis === "Entertainment"
                                  ? "Eq: Karaoke Masterpiece / Cabin / The Hall"
                                  : "Tulis deskripsi pengeluaran"
                          }
                        />
                      ) : (
                        <input className={inputCls} value={rowDeskripsi(r)} readOnly aria-readonly="true" />
                      )}
                    </div>
                    <div className="sm:col-span-4">
                      <label className={labelCls}>
                        Harga Satuan (Rp) <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        className={inputCls}
                        value={r.satuan}
                        onChange={(e) => updateRow(r.id, { satuan: e.target.value })}
                        placeholder="0"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className={labelCls}>b5 · Nominal (Qty × Harga Satuan)</label>
                      <input className={inputCls} value={formatRupiah(nominal)} readOnly aria-readonly="true" />
                    </div>
                    <div className="sm:col-span-4">
                      <label className={labelCls}>b6 · Bukti (JPG / PNG / PDF)</label>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) => handleBukti(r.id, e)}
                        className="field py-2 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-gold/20 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-gold-soft"
                      />
                      <p className="mt-1 text-[10px] text-white/40">
                        {r.bukti ? `Terpilih: ${r.bukti}` : TANPA_BUKTI}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3">
            <span className="text-xs font-semibold tracking-wider text-gold-soft uppercase">
              c1 · Total Pengajuan
            </span>
            <span className="font-display text-xl font-bold text-gold-soft">{formatRupiah(total)}</span>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2.5 text-xs text-red-300"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          <button type="button" onClick={handleShowPdf} className="btn-ghost">
            Show PDF
          </button>
          <button type="button" onClick={handleSubmit} className="btn-gold">
            {editing ? "Simpan Perubahan" : "Submit"}
          </button>
          <button type="button" onClick={onCancel} className="btn-ghost">
            Cancel
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-white/40">
          {editing
            ? "Perubahan langsung terlihat oleh HRD dan Finance."
            : "Setelah Submit, status menjadi PENGAJUAN (PENDING) dan masuk ke Pending List HRD/Finance."}
        </p>
      </div>
    </div>
  );
}

function esc(v: string | number | undefined): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** HTML siap cetak (A4 landscape) — tiruan Form Master Reimburse/Budgeting. */
function buildPreviewHtml({
  draft,
  user,
  nomor,
  judulPdf,
}: {
  draft: NewRequestDraft;
  user: TrialUser;
  nomor: string;
  judulPdf: string;
}): string {
  const total = draft.items.reduce((s, it) => s + it.nominal, 0);
  const kosong = Math.max(0, 10 - draft.items.length);
  const rows = draft.items
    .map(
      (it, i) => `<tr>
        <td>${i + 1}</td><td>${esc(formatTanggal(it.tanggal))}</td><td>${esc(it.jenis)}</td>
        <td>${esc(it.deskripsi)}</td><td>${esc(it.qty)}</td><td>${esc(formatRupiah(it.satuan))}</td>
        <td>${esc(formatRupiah(it.nominal))}</td><td>${esc(it.bukti)}</td></tr>`,
    )
    .join("");
  const emptyRows = Array.from({ length: kosong })
    .map(() => "<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>")
    .join("");
  const todayLabel = formatTanggal(today());

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(nomor)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 16px; background: #fff; }
  .bar { background: #0b7a22; color: #fff; text-align: center; padding: 10px 8px; font-size: 18px; font-weight: 700; }
  h1 { color: #0b7a22; text-align: center; font-size: 15px; margin: 10px 0 2px; }
  .no { text-align: center; font-weight: 700; font-size: 14px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; }
  .info td, .items td, .items th { border: 1px solid #333; padding: 4px 6px; font-size: 10px; }
  .info td.lbl { background: #eef5ee; font-weight: 700; width: 14%; }
  .items { margin-top: 10px; }
  .items th { background: #0b7a22; color: #fff; font-size: 10px; }
  .items td { height: 22px; }
  .total { display: flex; justify-content: flex-end; margin-top: 8px; font-size: 12px; font-weight: 700; }
  .total span { border: 1px solid #333; padding: 6px 12px; min-width: 220px; display: flex; justify-content: space-between; }
  .note { font-size: 9px; font-style: italic; margin-top: 8px; }
  .sig { margin-top: 10px; border: 1px solid #333; }
  .sig th { background: #0b7a22; color: #fff; font-size: 10px; padding: 4px; }
  .sig td { border: 1px solid #333; padding: 8px; font-size: 10px; vertical-align: top; height: 70px; }
  .sig .person { font-weight: 700; }
  .actions { margin: 18px auto 0; text-align: center; }
  .actions button { padding: 10px 22px; border: 0; border-radius: 999px; font-weight: 700; font-size: 13px; cursor: pointer; margin: 0 6px; background: #0b7a22; color: #fff; }
  @media print { .actions { display: none; } body { padding: 0; } }
</style></head><body>
  <div class="bar">PT. USAHA ADI SANGGORO (ASNET)</div>
  <h1>${esc(judulPdf)}</h1>
  <div class="no">${esc(nomor)}</div>
  <table class="info">
    <tr><td class="lbl">Nama Karyawan</td><td>${esc(user.nama)}</td><td class="lbl">NIK</td><td>${esc(draft.nik || "-")}</td></tr>
    <tr><td class="lbl">Divisi</td><td>${esc(user.division)}</td><td class="lbl">Tanggal Pengajuan</td><td>${esc(todayLabel)}</td></tr>
    <tr><td class="lbl">Keperluan</td><td>${esc(draft.keperluan)}</td><td class="lbl">Tanggal Pengeluaran</td><td>${esc(formatTanggal(draft.tanggalPengeluaran || ""))}</td></tr>
  </table>
  <table class="items">
    <thead><tr><th>No</th><th>Tanggal</th><th>Jenis Pengeluaran</th><th>Deskripsi</th><th>Qty</th><th>Harga Satuan</th><th>Nominal</th><th>Bukti</th></tr></thead>
    <tbody>${rows}${emptyRows}</tbody>
  </table>
  <div class="total"><span><b>TOTAL PENGAJUAN</b><b>${esc(formatRupiah(total))}</b></span></div>
  <p class="note">Dengan mengajukan ${draft.kategori.toLowerCase()} ini, saya menyatakan bahwa pengeluaran yang diajukan benar-benar digunakan untuk kepentingan pekerjaan/perusahaan dan bukti transaksi yang dilampirkan adalah benar.</p>
  <table class="sig"><tr><th colspan="4">PERSETUJUAN</th></tr>
    <tr><td style="width:40%"><div class="person">Diajukan Karyawan</div><div>${esc(user.nama)} (Huruf Bold)</div><div>${esc(user.division)} (Huruf Bold)</div><div style="margin-top:10px">${esc(todayLabel)}</div></td>
    <td><b>SPV/HEAD</b></td><td><b>HRD</b><br/><br/>-d1-</td><td><b>FINANCE</b><br/><br/>-d2-</td></tr></table>
  <div class="actions"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div>
</body></html>`;
}
