"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  formatRupiah,
  formatTanggal,
  localIsoNow,
  nomorPlaceholder,
  todayWib,
} from "@/lib/format";
import {
  JENIS_PENGELUARAN,
  LAINNYA,
  TANPA_BUKTI,
  TRANSPORT_DETAIL,
  type AppRequest,
  type AppUser,
  type Kategori,
} from "@/lib/types";
import PdfDoc, { watermarkForRequest, type PdfDocData } from "./PdfDoc";
import { BurstButton, GlassSelect, PressButton, Toast } from "./Ui";

type Row = {
  key: string;
  tanggal: string;
  jenis: string;
  jenisCustom: string;
  detail: string;
  deskripsi: string;
  qty: string;
  satuan: string;
  buktiNama: string;
  file: File | null;
  existingBuktiFileId: string | null;
  existingBuktiNama: string | null;
};

let seq = 0;
function makeKey(): string {
  seq += 1;
  return `row-${Date.now()}-${seq}`;
}

function emptyRow(tanggal = todayWib()): Row {
  return {
    key: makeKey(),
    tanggal,
    jenis: "",
    jenisCustom: "",
    detail: "",
    deskripsi: "",
    qty: "1",
    satuan: "",
    buktiNama: "",
    file: null,
    existingBuktiFileId: null,
    existingBuktiNama: null,
  };
}

function rowsFromRequest(r: AppRequest): Row[] {
  if (r.items.length === 0) return [emptyRow(), emptyRow(), emptyRow()];
  const rows = r.items.map((it): Row => {
    const known = (JENIS_PENGELUARAN as readonly string[]).includes(it.jenis);
    const jenis = known ? it.jenis : LAINNYA;
    let detail = "";
    let deskripsi = it.deskripsi;
    if (jenis === "Transport") {
      if ((TRANSPORT_DETAIL as readonly string[]).includes(it.deskripsi)) {
        detail = it.deskripsi;
        deskripsi = "";
      } else {
        detail = LAINNYA;
        deskripsi = it.deskripsi;
      }
    }
    return {
      key: makeKey(),
      tanggal: it.tanggal,
      jenis,
      jenisCustom: known ? "" : it.jenis,
      detail,
      deskripsi,
      qty: String(it.qty),
      satuan: String(it.satuan),
      buktiNama: "",
      file: null,
      existingBuktiFileId: it.buktiFileId,
      existingBuktiNama: it.buktiNama,
    };
  });
  while (rows.length < 3) rows.push(emptyRow());
  return rows.slice(0, 10);
}

function rowNominal(r: Row): number {
  const qty = Number(r.qty);
  const satuan = Number(r.satuan);
  if (!Number.isFinite(qty) || !Number.isFinite(satuan) || qty <= 0 || satuan <= 0) return 0;
  return Math.round(qty * satuan);
}

function rowJenis(r: Row): string {
  return r.jenis === LAINNYA ? r.jenisCustom.trim() : r.jenis;
}

function rowDeskripsi(r: Row): string {
  if (r.jenis === "Transport") return r.detail === LAINNYA ? r.deskripsi.trim() : r.detail;
  return r.deskripsi.trim();
}

function rowBukti(r: Row): string {
  if (r.file) return r.file.name;
  if (r.existingBuktiNama) return r.existingBuktiNama;
  return r.buktiNama.trim() || TANPA_BUKTI;
}

function rowFilled(r: Row): boolean {
  return Boolean(
    r.jenis || r.jenisCustom.trim() || r.detail || r.deskripsi.trim() || Number(r.satuan) > 0 || r.file || r.buktiNama.trim(),
  );
}

function rowError(r: Row, idx: number): string | null {
  if (!rowJenis(r)) return `Baris ${idx + 1}: pilih / isi jenis pengeluaran.`;
  if (!rowDeskripsi(r)) return `Baris ${idx + 1}: deskripsi wajib diisi.`;
  if (!r.tanggal) return `Baris ${idx + 1}: tanggal wajib diisi.`;
  if (!(Number(r.qty) >= 1)) return `Baris ${idx + 1}: qty minimal 1.`;
  if (!(Number(r.satuan) >= 1)) return `Baris ${idx + 1}: nominal harus lebih dari 0.`;
  return null;
}

const labelCls = "mb-1 block text-[11px] font-medium";
const req = <span className="ml-0.5 text-red-400">*</span>;

export default function RequestForm({
  kategori,
  user,
  initial,
  onCancel,
  onDone,
}: {
  kategori: Kategori;
  user: AppUser;
  initial?: AppRequest;
  onCancel: () => void;
  onDone: () => void;
}) {
  const editing = Boolean(initial);
  const today = todayWib();
  const [step, setStep] = useState<"form" | "preview" | "done">("form");
  const [keperluan, setKeperluan] = useState(initial?.keperluan ?? "");
  const [nik, setNik] = useState(initial?.nik ?? "");
  const [tanggalPengeluaran, setTanggalPengeluaran] = useState(initial?.tanggalPengeluaran ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    initial ? rowsFromRequest(initial) : [emptyRow(), emptyRow(), emptyRow()],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ nomor: string; pdfFileId: string | null } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [flyerFile, setFlyerFile] = useState<File | null>(null);
  const [flyerPreview, setFlyerPreview] = useState<string | null>(null);
  const [existingFlyer, setExistingFlyer] = useState<{ id: string; name: string } | null>(
    initial?.flyerFileId ? { id: initial.flyerFileId, name: initial.flyerNama || "flayer" } : null,
  );
  const [flyerHapus, setFlyerHapus] = useState(false);

  const previewNomor = initial?.no ?? nomorPlaceholder(kategori, today);
  const tanggalPengajuan = initial?.tanggalPengajuan ?? today;
  const total = rows.reduce((sum, r) => sum + rowNominal(r), 0);
  const labelCls2 = `${labelCls}`;

  function patchRow(key: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setError(null);
  }

  function addRow() {
    if (rows.length >= 10) {
      setError("Maksimal 10 baris pengeluaran sesuai Form Master.");
      return;
    }
    setRows((prev) => [...prev, emptyRow()]);
  }

  function removeRow(key: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  function handleFile(key: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      patchRow(key, { file: null });
      return;
    }
    const okType =
      ["image/jpeg", "image/jpg", "image/png", "application/pdf"].includes(file.type) ||
      /\.(jpe?g|png|pdf)$/i.test(file.name);
    if (!okType) {
      setError("Bukti harus berupa JPEG/JPG/PNG/PDF.");
      e.target.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Ukuran bukti maksimal 4 MB.");
      e.target.value = "";
      return;
    }
    patchRow(key, { file });
  }

  function handleFlyer(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    const okType =
      ["image/jpeg", "image/jpg", "image/png", "application/pdf"].includes(file.type) ||
      /\.(jpe?g|png|pdf)$/i.test(file.name);
    if (!okType) {
      setError("Flayer harus berupa JPEG/JPG/PNG/PDF.");
      e.target.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Ukuran flayer maksimal 4 MB.");
      e.target.value = "";
      return;
    }
    setError(null);
    setFlyerFile(file);
    setFlyerHapus(false);
    if (file.type.startsWith("image/")) setFlyerPreview(URL.createObjectURL(file));
    else setFlyerPreview(null);
  }

  function buildForPreview(): PdfDocData | null {
    setError(null);
    if (!keperluan.trim()) {
      setError("Keperluan wajib diisi.");
      return null;
    }
    const filled = rows.filter(rowFilled);
    if (filled.length === 0) {
      setError("Isi minimal 1 baris pengeluaran.");
      return null;
    }
    for (let i = 0; i < filled.length; i++) {
      const err = rowError(filled[i], i);
      if (err) {
        setError(err);
        return null;
      }
    }
    return {
      kategori,
      nomor: previewNomor,
      nama: user.nama,
      divisi: user.division,
      keperluan: keperluan.trim(),
      nik: nik.trim() || null,
      tanggalPengajuan,
      submittedAt: initial?.submittedAt ?? localIsoNow(),
      tanggalPengeluaran: tanggalPengeluaran || null,
      items: filled.map((r) => ({
        tanggal: r.tanggal,
        jenis: rowJenis(r),
        deskripsi: rowDeskripsi(r),
        qty: Number(r.qty),
        nominal: rowNominal(r),
        bukti: kategori === "Budgeting" ? "" : rowBukti(r),
      })),
      total: filled.reduce((s, r) => s + rowNominal(r), 0),
      history: initial?.history ?? [],
      watermark: initial ? watermarkForRequest(initial) : null,
      flyerName:
        kategori === "Budgeting"
          ? flyerFile?.name ?? (existingFlyer && !flyerHapus ? existingFlyer.name : null)
          : null,
      flyerPreviewUrl:
        kategori === "Budgeting" && !flyerHapus
          ? flyerPreview ?? (existingFlyer && /\.(jpe?g|png)$/i.test(existingFlyer.name) ? `/api/files/${existingFlyer.id}` : null)
          : null,
    };
  }

  const [doc, setDoc] = useState<PdfDocData | null>(null);

  function handleShowPdf() {
    const data = buildForPreview();
    if (!data) return;
    setDoc(data);
    setStep("preview");
    window.setTimeout(() => scrollRef.current?.scrollTo({ top: 0 }), 30);
  }

  async function handleSubmit() {
    if (!doc) return;
    setBusy(true);
    setError(null);
    const submittedAt = localIsoNow();
    try {
      const filled = rows.filter(rowFilled);
      const fd = new FormData();
      fd.set("keperluan", keperluan.trim());
      fd.set("nik", nik.trim());
      fd.set("tanggalPengeluaran", tanggalPengeluaran || "");
      fd.set("submittedAt", submittedAt);
      if (!editing) fd.set("kategori", kategori);
      const itemsPayload = filled.map((r) => ({
        tanggal: r.tanggal,
        jenis: rowJenis(r),
        deskripsi: rowDeskripsi(r),
        qty: Number(r.qty),
        satuan: Number(r.satuan),
        nominal: rowNominal(r),
        buktiNama: kategori === "Budgeting" ? null : r.file ? r.file.name : r.buktiNama.trim() || null,
        buktiFileId: r.existingBuktiFileId,
      }));
      fd.set("items", JSON.stringify(itemsPayload));
      rows.forEach((r) => {
        const idx = filled.findIndex((f) => f.key === r.key);
        if (r.file && idx >= 0) fd.set(`bukti_${idx}`, r.file);
      });
      if (kategori === "Budgeting") {
        if (flyerFile) fd.set("flyer", flyerFile);
        else if (flyerHapus) fd.set("flyerHapus", "1");
      }

      const res = await fetch(editing ? `/api/requests/${initial!.id}` : "/api/requests", {
        method: editing ? "PATCH" : "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        id?: string;
        nomor?: string;
        pdfFileId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal menyimpan pengajuan.");
        return;
      }
      const nomorResmi = data.nomor || previewNomor;
      setDoc((d) => (d ? { ...d, nomor: nomorResmi, submittedAt } : d));
      setResult({ nomor: nomorResmi, pdfFileId: data.pdfFileId ?? initial?.pdfFileId ?? null });
      setStep("done");
      onDone();
    } catch {
      setError("Tidak dapat menghubungi server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function shareWhatsapp() {
    if (!result) return;
    const fileName = `${result.nomor.replace(/\//g, "-")}.pdf`;
    const text = `Pengajuan ASNET ${result.nomor}`;
    try {
      if (result.pdfFileId) {
        const res = await fetch(`/api/files/${result.pdfFileId}`);
        if (res.ok) {
          const blob = await res.blob();
          const file = new File([blob], fileName, { type: "application/pdf" });
          const nav = navigator as Navigator & {
            canShare?: (data: { files?: File[] }) => boolean;
            share?: (data: { files?: File[]; text?: string; title?: string }) => Promise<void>;
          };
          if (nav.canShare?.({ files: [file] }) && nav.share) {
            await nav.share({ files: [file], text, title: fileName });
            return;
          }
        }
      }
    } catch {
      // lanjut ke fallback wa.me
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${window.location.origin}`)}`, "_blank", "noopener");
  }

  function downloadPdf() {
    if (!result?.pdfFileId) return;
    const a = document.createElement("a");
    a.href = `/api/files/${result.pdfFileId}?download=1`;
    a.download = `${result.nomor.replace(/\//g, "-")}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const title = editing
    ? `Edit Pengajuan ${initial!.no}`
    : kategori === "Reimburse"
      ? "Tambah Pengajuan — Reimburse"
      : "Tambah Pengajuan — Budgeting";

  // ---------------------------------------------------------------- preview / done overlay
  if (step === "preview" || step === "done") {
    return (
      <div className="doc-overlay" ref={scrollRef}>
        <div className="no-print mx-auto mb-4 flex w-full max-w-[297mm] flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] tracking-[0.18em] text-gold-soft uppercase">Pratinjau PDF — A4 Landscape</p>
            <h3 className="font-display text-xl font-bold text-white">{result?.nomor || doc?.nomor}</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {step === "preview" ? (
              <>
                <PressButton variant="ghost" onClick={() => setStep("form")} disabled={busy}>
                  ← Kembali ke Form
                </PressButton>
                <PressButton variant="blue" onClick={() => window.print()}>
                  🖨 Cetak / Save PDF
                </PressButton>
                <BurstButton variant="green" onClick={() => void handleSubmit()} disabled={busy}>
                  {busy ? "Menyimpan…" : editing ? "✔ Submit Perubahan" : "✔ Submit"}
                </BurstButton>
              </>
            ) : (
              <>
                <PressButton variant="green" onClick={() => void shareWhatsapp()}>
                  ➤ Kirim via WhatsApp
                </PressButton>
                <PressButton variant="blue" onClick={downloadPdf}>
                  ⬇ Download PDF
                </PressButton>
                <BurstButton variant="gold" onClick={() => { onDone(); onCancel(); }}>
                  ✔ Selesai
                </BurstButton>
              </>
            )}
          </div>
        </div>

        {step === "done" && result ? (
          <div className="no-print mx-auto mb-4 w-full max-w-[297mm] rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            Pengajuan tersimpan sebagai <b className="font-mono">{result.nomor}</b>. Nama file PDF = nomor form.
            Status: <b>Pengajuan (Pending)</b>.
          </div>
        ) : null}

        {error ? (
          <div className="no-print mx-auto mb-4 w-full max-w-[297mm]">
            <Toast message={error} tone="error" />
          </div>
        ) : null}

        {doc ? <PdfDoc data={doc} /> : null}
      </div>
    );
  }

  // ---------------------------------------------------------------- form
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 px-3 py-8 backdrop-blur-sm sm:px-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-form-title"
    >
      <div className="panel-solid my-auto w-full max-w-5xl p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.2em] uppercase" style={{ color: "var(--gold-soft)" }}>
              {kategori === "Reimburse" ? "Form Pengajuan Reimburse" : "Form Pengajuan Budgeting"}
            </p>
            <h3 id="request-form-title" className="mt-1 font-display text-2xl font-bold">
              {title}
            </h3>
            <p className="mt-1 text-xs muted">
              Nomor Form: <span className="font-mono tx-gold">{previewNomor}</span> · Tanggal Pengajuan:{" "}
              {formatTanggal(tanggalPengajuan)}
            </p>
          </div>
          <PressButton variant="ghost" size="sm" onClick={onCancel}>
            ✕ Tutup
          </PressButton>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls2}>Nama Karyawan</label>
            <input className="field2" value={user.nama} readOnly disabled />
          </div>
          <div>
            <label className={labelCls2}>Divisi/Departement</label>
            <input className="field2" value={user.division} readOnly disabled />
          </div>
          <div>
            <label className={labelCls2}>
              Keperluan{req}
            </label>
            <input
              className="field2"
              value={keperluan}
              onChange={(e) => {
                setKeperluan(e.target.value);
                setError(null);
              }}
              placeholder="eg: Kunjungan client ke Bekasi"
            />
          </div>
          <div>
            <label className={labelCls2}>NIK (tidak wajib)</label>
            <input className="field2" value={nik} onChange={(e) => setNik(e.target.value)} placeholder="Opsional" />
          </div>
          <div>
            <label className={labelCls2}>Tanggal Pengajuan</label>
            <input className="field2" value={formatTanggal(tanggalPengajuan)} readOnly disabled />
          </div>
          <div>
            <label className={labelCls2}>Tanggal Pengeluaran</label>
            <input
              type="date"
              className="field2"
              value={tanggalPengeluaran}
              onChange={(e) => setTanggalPengeluaran(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          <h4 className="font-display text-sm font-bold">
            {kategori === "Budgeting" ? "Rencana Pengeluaran" : "Rincian Pengeluaran"}
          </h4>
          <span className="text-[11px] muted">
            {kategori === "Budgeting"
              ? "Bukti diisi setelah approval — awal 3 baris, tombol + untuk menambah (maks. 10)"
              : "Awal 3 baris — tombol + untuk menambah (maks. 10)"}
          </span>
        </div>

        <div className="mt-2 space-y-3">
          {rows.map((r, idx) => {
            const filled = rowFilled(r);
            const nominal = rowNominal(r);
            return (
              <div key={r.key} className={`panel p-3 ${filled ? "" : "opacity-80"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold tracking-wider uppercase soft">Baris {idx + 1}</span>
                  {rows.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeRow(r.key)}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Hapus baris
                    </button>
                  ) : null}
                </div>
                <div className="mt-2 grid gap-2 md:grid-cols-12">
                  <div className="md:col-span-2">
                    <label className={labelCls2}>Tanggal{req}</label>
                    <input
                      type="date"
                      className="field2"
                      value={r.tanggal}
                      onChange={(e) => patchRow(r.key, { tanggal: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={labelCls2}>Jenis Pengeluaran{req}</label>
                    <GlassSelect
                      compact
                      ariaLabel="Jenis Pengeluaran"
                      placeholder="Pilih…"
                      value={r.jenis}
                      onChange={(v) =>
                        patchRow(r.key, { jenis: v, detail: "", deskripsi: "", jenisCustom: "" })
                      }
                      options={[
                        ...JENIS_PENGELUARAN.map((j) => ({ value: j, label: j })),
                        { value: LAINNYA, label: "+ Lainnya" },
                      ]}
                    />
                    {r.jenis === LAINNYA ? (
                      <input
                        className="field2 mt-1.5"
                        value={r.jenisCustom}
                        onChange={(e) => patchRow(r.key, { jenisCustom: e.target.value })}
                        placeholder="Tulis jenis lainnya…"
                      />
                    ) : null}
                  </div>
                  <div className="md:col-span-4">
                    {r.jenis === "Transport" ? (
                      <>
                        <label className={labelCls2}>Deskripsi{req}</label>
                        <GlassSelect
                          compact
                          ariaLabel="Deskripsi Transport"
                          placeholder="Pilih…"
                          value={r.detail}
                          onChange={(v) => patchRow(r.key, { detail: v })}
                          options={[
                            ...TRANSPORT_DETAIL.map((d) => ({ value: d, label: d })),
                            { value: LAINNYA, label: "+ Lainnya" },
                          ]}
                        />
                        {r.detail === LAINNYA ? (
                          <input
                            className="field2 mt-1.5"
                            value={r.deskripsi}
                            onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                            placeholder="Tulis deskripsi transport…"
                          />
                        ) : null}
                      </>
                    ) : r.jenis === "Konsumsi" ? (
                      <>
                        <label className={labelCls2}>Deskripsi{req}</label>
                        <GlassSelect
                          compact
                          ariaLabel="Deskripsi Konsumsi"
                          value={r.detail || "Makan & Minum"}
                          onChange={(v) => patchRow(r.key, { detail: v })}
                          options={[
                            { value: "Makan & Minum", label: "Makan & Minum" },
                            { value: LAINNYA, label: "+ Lainnya" },
                          ]}
                        />
                        {r.detail === LAINNYA ? (
                          <input
                            className="field2 mt-1.5"
                            value={r.deskripsi}
                            onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                            placeholder="Tulis deskripsi konsumsi…"
                          />
                        ) : (
                          <>
                            <input
                              className="field2 mt-1.5"
                              value={r.deskripsi}
                              onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                              placeholder={
                                kategori === "Budgeting"
                                  ? "Eq: Makan dan minum untuk Event Jalan Malam"
                                  : "Eq: Makan dan minum bersama Client di Rumah Makan Padang"
                              }
                            />
                            <p className="mt-1 text-[10px] muted">
                              <span className="text-red-400">*</span> Wajib diisi — deskripsi untuk pilihan
                              Makan &amp; Minum.
                            </p>
                          </>
                        )}
                      </>
                    ) : r.jenis === "Green Fee" ? (
                      <>
                        <label className={labelCls2}>Deskripsi{req}</label>
                        <input
                          className="field2"
                          value={r.deskripsi}
                          onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                          placeholder="Eq: Event APJII Cup 23 Januari 2026"
                        />
                        <p className="mt-1 text-[10px] muted">
                          <span className="text-red-400">*</span> Wajib diisi.
                        </p>
                      </>
                    ) : r.jenis === "Entertainment" ? (
                      <>
                        <label className={labelCls2}>Deskripsi{req}</label>
                        <input
                          className="field2"
                          value={r.deskripsi}
                          onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                          placeholder="Eq: Karoke Masterpiece / Cabin / The H"
                        />
                        <p className="mt-1 text-[10px] muted">
                          <span className="text-red-400">*</span> Wajib diisi.
                        </p>
                      </>
                    ) : (
                      <>
                        <label className={labelCls2}>Deskripsi{req}</label>
                        <input
                          className="field2"
                          value={r.deskripsi}
                          onChange={(e) => patchRow(r.key, { deskripsi: e.target.value })}
                          placeholder={r.jenis ? "Tulis deskripsi pengeluaran…" : "Pilih jenis dulu…"}
                          disabled={!r.jenis}
                        />
                        {r.jenis ? (
                          <p className="mt-1 text-[10px] muted">
                            <span className="text-red-400">*</span> Wajib diisi.
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>
                  <div className="md:col-span-1">
                    <label className={labelCls2}>Qty{req}</label>
                    <input
                      type="number"
                      min={1}
                      className="field2"
                      value={r.qty}
                      onChange={(e) => patchRow(r.key, { qty: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className={labelCls2}>Nominal{req}</label>
                    <input
                      type="number"
                      min={1}
                      className="field2"
                      value={r.satuan}
                      onChange={(e) => patchRow(r.key, { satuan: e.target.value })}
                      placeholder="Rp"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={labelCls2}>Total Baris</label>
                    <input className="field2 font-semibold" value={formatRupiah(nominal)} readOnly disabled />
                  </div>
                  {kategori === "Reimburse" ? (
                    <div className="md:col-span-4">
                      <label className={labelCls2}>Bukti (JPEG/JPG/PNG/PDF)</label>
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,application/pdf"
                        className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
                        onChange={(e) => handleFile(r.key, e)}
                      />
                      <input
                        className="field2 mt-1.5"
                        value={r.buktiNama}
                        onChange={(e) => patchRow(r.key, { buktiNama: e.target.value })}
                        placeholder={r.file || r.existingBuktiNama ? r.file?.name || r.existingBuktiNama || "" : "Tidak ada Kuitansi, langsung di berikan Cash"}
                      />
                      {r.file || r.existingBuktiNama ? (
                        <p className="mt-1 text-[10px] text-emerald-500">
                          Bukti: {r.file?.name || r.existingBuktiNama}
                        </p>
                      ) : (
                        <p className="mt-1 text-[10px] muted">Tanpa kuitansi: tulis keterangan di bar atas.</p>
                      )}
                    </div>
                  ) : (
                    <div className="md:col-span-4">
                      <label className={labelCls2}>Bukti</label>
                      <p className="rounded-xl border px-3 py-2 text-[11px] leading-relaxed muted" style={{ borderColor: "var(--line)" }}>
                        Bukti tidak diisi saat pengajuan Budgeting. Bukti diupload user setelah
                        HRD/Finance melakukan Approval (menu Pending - Bukti Pengeluaran Budgeting).
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <PressButton variant="ghost" size="sm" onClick={addRow} disabled={rows.length >= 10}>
            + Tambah Baris ({rows.length}/10)
          </PressButton>
          <p className="text-sm">
            <span className="muted">Total Pengajuan: </span>
            <span className="font-display text-xl font-bold tx-gold">{formatRupiah(total)}</span>
          </p>
        </div>

        {kategori === "Budgeting" ? (
          <div className="panel mt-4 p-4">
            <h4 className="font-display text-sm font-bold">Flayer Event (tidak wajib)</h4>
            <p className="mt-1 text-[11px] muted">
              Upload flayer event berupa JPG/JPEG/PNG/PDF (maks. 4 MB). Bila diupload, flayer tampil di
              halaman kedua PDF. Bukti Transfer dari HRD/Finance akan ditempel di halaman yang sama.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input
                id="budgeting-flyer"
                type="file"
                accept="image/jpeg,image/jpg,image/png,application/pdf"
                className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
                onChange={handleFlyer}
              />
              <div className="text-[11px] leading-relaxed">
                {flyerFile ? (
                  <span className="text-emerald-500">Flayer dipilih: {flyerFile.name}</span>
                ) : existingFlyer && !flyerHapus ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-emerald-500">Flayer tersimpan: {existingFlyer.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setExistingFlyer(null);
                        setFlyerHapus(true);
                        setFlyerPreview(null);
                      }}
                      className="text-red-400 underline"
                    >
                      Hapus flayer
                    </button>
                  </span>
                ) : (
                  <span className="muted">Belum ada flayer event.</span>
                )}
              </div>
            </div>
            {flyerPreview ? (
              <img
                src={flyerPreview}
                alt="Pratinjau flayer event"
                className="mt-3 max-h-48 w-auto rounded-xl border object-contain"
                style={{ borderColor: "var(--line)" }}
              />
            ) : null}
          </div>
        ) : null}

        {error ? <Toast message={error} tone="error" /> : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <PressButton variant="ghost" onClick={onCancel} disabled={busy}>
            Batal
          </PressButton>
          <PressButton variant="gold" onClick={handleShowPdf} disabled={busy}>
            👁 Show PDF
          </PressButton>
        </div>
      </div>
    </div>
  );
}

