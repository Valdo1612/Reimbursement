"use client";

import { useState, type ChangeEvent } from "react";
import { formatRupiah, formatTanggal, todayWib } from "@/lib/format";
import {
  JENIS_PENGELUARAN,
  LAINNYA,
  statusLabel,
  type AppRequest,
  type AppUser,
  type RequestItem,
  type RequestItemProof,
} from "@/lib/types";
import { BurstButton, GlassSelect, PressButton, ProgressIndicators, Toast } from "./Ui";
import { PdfCanvasPreview } from "./ApprovalPanel";

type Notify = (text: string, tone: "ok" | "error") => void;

const PULSE_HINT =
  'Bila Budget melebihi Total Pengajuan yang di berikan, tetap lakukan upload dan tambah baris, lalu Pilih "Reimbuser Form" di "View PDF" setelah anda sudah mengupload dan mengisi barisnya';

function validateBukti(file: File): string | null {
  const okType =
    ["image/jpeg", "image/jpg", "image/png", "application/pdf"].includes(file.type) ||
    /\.(jpe?g|png|pdf)$/i.test(file.name);
  if (!okType) return "File harus berupa JPG/JPEG/PNG/PDF.";
  if (file.size > 4 * 1024 * 1024) return "Ukuran file maksimal 4 MB.";
  return null;
}

function itemHasProof(it: RequestItem): boolean {
  return (it.buktiFiles?.length ?? 0) > 0;
}

function itemComplete(it: RequestItem): boolean {
  return itemHasProof(it) || Boolean(it.buktiAlasan && it.buktiAlasan.trim());
}

function CounterCard({
  label,
  value,
  hint,
  tone = "gold",
}: {
  label: string;
  value: number;
  hint: string;
  tone?: "gold" | "green" | "red";
}) {
  const bar =
    tone === "green"
      ? "from-emerald-400/80 to-emerald-600/60"
      : tone === "red"
        ? "from-red-400/80 to-red-600/60"
        : "from-[#f6b51e] to-[#b97a0a]";
  return (
    <div className="panel relative overflow-hidden p-4">
      <span className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${bar}`} />
      <p className="text-[11px] font-medium muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold tx-gold">{value}</p>
      <p className="mt-1 text-[11px] leading-snug soft">{hint}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Satu baris Rencana Pengeluaran: bukti (bisa banyak file) atau alasan tanpa bukti.
// ---------------------------------------------------------------------------
function ProofItemEditor({
  r,
  it,
  index,
  editable,
  onChanged,
  notify,
}: {
  r: AppRequest;
  it: RequestItem;
  index: number;
  editable: boolean;
  onChanged: () => Promise<void> | void;
  notify: Notify;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reason, setReason] = useState(it.buktiAlasan ?? "");
  const proofs = it.buktiFiles ?? [];
  const hasProof = proofs.length > 0;

  async function uploadFiles(e: ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (list.length === 0) return;
    for (const f of list) {
      const bad = validateBukti(f);
      if (bad) {
        setErr(`Baris ${index + 1}: ${bad}`);
        return;
      }
    }
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.set("action", "upload");
      fd.set("itemId", it.id);
      list.forEach((f) => fd.append("files", f));
      const res = await fetch(`/api/requests/${r.id}/proof-items`, { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErr(data.error || "Gagal mengupload bukti pengeluaran.");
        return;
      }
      notify(`${list.length} bukti tersimpan di Baris ${index + 1}.`, "ok");
      await onChanged();
    } catch {
      setErr("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  async function removeProof(p: RequestItemProof) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/requests/${r.id}/proof-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", itemId: it.id, proofId: p.id }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErr(data.error || "Gagal menghapus bukti pengeluaran.");
        return;
      }
      notify(`Bukti ${p.nama} dihapus dari Baris ${index + 1}.`, "ok");
      await onChanged();
    } catch {
      setErr("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  async function saveReason() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/requests/${r.id}/proof-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "alasan", itemId: it.id, alasan: reason }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErr(data.error || "Gagal menyimpan alasan.");
        return;
      }
      notify(reason.trim() ? `Alasan Baris ${index + 1} tersimpan.` : `Alasan Baris ${index + 1} dihapus.`, "ok");
      await onChanged();
    } catch {
      setErr("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)" }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold tracking-wider uppercase soft">Baris {index + 1}</p>
          <p className="text-sm font-medium">
            {it.jenis} — {it.deskripsi}
          </p>
          <p className="text-[11px] soft">
            {formatTanggal(it.tanggal)} · Qty {it.qty} · {formatRupiah(it.nominal)}
          </p>
        </div>
        {it.reimburseNomor ? (
          <span className="chip chip-gold font-mono text-[10px]">Proses Reimbuse {it.reimburseNomor}</span>
        ) : itemComplete(it) ? (
          <span className="text-[11px] font-semibold text-emerald-500">✓ Lengkap</span>
        ) : (
          <span className="text-[11px] font-semibold text-amber-500">Belum lengkap</span>
        )}
      </div>

      {proofs.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {proofs.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
              style={{ borderColor: "var(--line)" }}
            >
              <a
                href={`/api/files/${p.fileId}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate tx-gold underline"
              >
                📎 {p.nama}
              </a>
              {editable ? (
                <button
                  type="button"
                  onClick={() => void removeProof(p)}
                  disabled={busy}
                  className="shrink-0 text-[11px] font-semibold text-red-400 hover:underline disabled:opacity-50"
                >
                  Hapus
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {!editable && !hasProof && it.buktiAlasan ? (
        <p className="mt-2 text-[11px] text-amber-500">Tanpa bukti: {it.buktiAlasan}</p>
      ) : null}

      {editable ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`proof-file-${it.id}`}
              className="mb-1 block text-[11px] font-medium muted"
            >
              Upload Bukti Baris {index + 1} (bisa lebih dari 1 file)
            </label>
            <input
              id={`proof-file-${it.id}`}
              type="file"
              multiple
              accept="image/jpeg,image/jpg,image/png,application/pdf"
              disabled={busy}
              onChange={(e) => void uploadFiles(e)}
              className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
            />
            <p className="mt-1 text-[10px] muted">
              JPG/JPEG/PNG/PDF, maks. 4 MB per file. Pilih beberapa file sekaligus bila perlu.
            </p>
          </div>
          {hasProof ? (
            <p className="self-center text-[11px] text-emerald-500">
              ✓ Bukti baris ini sudah ada ({proofs.length} file). File salah dapat dihapus satu per satu.
            </p>
          ) : (
            <div>
              <label
                htmlFor={`proof-reason-${it.id}`}
                className="mb-1 block text-[11px] font-medium muted"
              >
                Tidak ada bukti? Tulis alasan tanpa bukti
              </label>
              <div className="flex gap-2">
                <input
                  id={`proof-reason-${it.id}`}
                  className="field2 min-w-0 flex-1"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setErr(null);
                  }}
                  placeholder="Contoh: Langsung di bayar cash, dengan saksi Bu Umi"
                />
                <PressButton
                  size="sm"
                  variant="ghost"
                  onClick={() => void saveReason()}
                  disabled={busy || reason.trim() === (it.buktiAlasan ?? "")}
                >
                  Simpan
                </PressButton>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {err ? <Toast message={err} tone="error" /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kartu pengajuan Budgeting milik Pekerja (upload bukti, tambah baris, View PDF)
// ---------------------------------------------------------------------------
function BudgetProofCard({
  r,
  onChanged,
  onPreview,
  notify,
}: {
  r: AppRequest;
  onChanged: () => Promise<void> | void;
  onPreview: (r: AppRequest) => void;
  notify: Notify;
}) {
  const [adding, setAdding] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [tanggal, setTanggal] = useState(todayWib());
  const [jenis, setJenis] = useState("");
  const [jenisCustom, setJenisCustom] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [qty, setQty] = useState("1");
  const [nominal, setNominal] = useState("");

  const editable = r.status === "pending_proof";
  const allComplete = r.items.length > 0 && r.items.every(itemComplete);
  const rowTotal = Math.max(0, Math.round((Number(qty) || 0) * (Number(nominal) || 0)));

  async function addItem() {
    setMsg(null);
    const jenisFinal = jenis === LAINNYA ? jenisCustom.trim() : jenis;
    if (!jenisFinal) {
      setMsg({ text: "Jenis Pengeluaran wajib diisi.", tone: "error" });
      return;
    }
    if (!deskripsi.trim()) {
      setMsg({ text: "Deskripsi wajib diisi.", tone: "error" });
      return;
    }
    if (!(Number(qty) >= 1)) {
      setMsg({ text: "Qty minimal 1.", tone: "error" });
      return;
    }
    if (!(Number(nominal) >= 1)) {
      setMsg({ text: "Nominal harus lebih dari 0.", tone: "error" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/requests/${r.id}/proof-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add-item",
          tanggal,
          jenis: jenisFinal,
          deskripsi: deskripsi.trim(),
          qty: Number(qty),
          satuan: Number(nominal),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menambah baris pengeluaran.", tone: "error" });
        return;
      }
      setAdding(false);
      setJenis("");
      setJenisCustom("");
      setDeskripsi("");
      setQty("1");
      setNominal("");
      setTanggal(todayWib());
      notify(`Baris pengeluaran baru ditambahkan ke ${r.no}.`, "ok");
      await onChanged();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel-solid mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
          <p className="mt-1 text-sm font-semibold">{r.keperluan}</p>
          <p className="mt-0.5 text-[11px] soft">
            {formatTanggal(r.tanggalPengajuan)} · {formatRupiah(r.nominal)} ·{" "}
            <span className="tx-gold">{statusLabel(r)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.pdfFileId ? (
            <a
              href={`/api/files/${r.pdfFileId}?download=1`}
              download={`${r.no.replace(/\//g, "-")}.pdf`}
              className="btn3d ghost sm"
            >
              ⬇ Download
            </a>
          ) : null}
        </div>
      </div>

      {r.status === "pending_proof" && r.proofRejectReason ? (
        <p className="mt-3 rounded-xl border border-red-400/40 bg-red-400/10 px-3 py-2 text-[11px] leading-relaxed text-red-400">
          <b>Not Valid{r.proofRejectBy ? ` oleh ${r.proofRejectBy}` : ""}.</b> {r.proofRejectReason}. Silakan
          upload ulang bukti pengeluaran yang sesuai.
        </p>
      ) : null}

      {editable ? (
        <>
          <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-amber-500">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold">Upload dan tambahkan Bukti Pengeluaran</p>
              <button
                type="button"
                onClick={() => setPulseOpen((v) => !v)}
                className="pulse-ring"
                aria-label="Informasi bila Budget melebihi Total Pengajuan"
                aria-expanded={pulseOpen}
              />
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-500/90">
              Upload dan Tambahkan baris Pengeluaran dalam bentuk (JPG/JPEG/PNG/PDF).
            </p>
            {pulseOpen ? (
              <p className="mt-2 rounded-lg border border-amber-400/30 bg-black/20 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200">
                {PULSE_HINT}
              </p>
            ) : null}
          </div>

          <div className="mt-3 space-y-2">
            {r.items.map((it, i) => (
              <ProofItemEditor
                key={`${it.id}:${it.buktiFiles.length}:${it.buktiAlasan ?? ""}:${it.reimburseNomor ?? ""}`}
                r={r}
                it={it}
                index={i}
                editable={editable}
                onChanged={onChanged}
                notify={notify}
              />
            ))}
          </div>

          {adding ? (
            <div
              className="mt-3 rounded-xl border p-3"
              style={{ borderColor: "var(--line)" }}
            >
              <p className="text-xs font-semibold">Tambah Jenis Pengeluaran</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-12">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium muted">Tanggal</label>
                  <input
                    type="date"
                    className="field2"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-medium muted">Jenis Pengeluaran</label>
                  <GlassSelect
                    compact
                    ariaLabel="Jenis Pengeluaran"
                    placeholder="Pilih…"
                    value={jenis}
                    onChange={(v) => {
                      setJenis(v);
                      setJenisCustom("");
                    }}
                    options={[
                      ...JENIS_PENGELUARAN.map((j) => ({ value: j, label: j })),
                      { value: LAINNYA, label: "+ Lainnya" },
                    ]}
                  />
                  {jenis === LAINNYA ? (
                    <input
                      className="field2 mt-1.5"
                      value={jenisCustom}
                      onChange={(e) => setJenisCustom(e.target.value)}
                      placeholder="Tulis jenis lainnya…"
                    />
                  ) : null}
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-medium muted">Deskripsi</label>
                  <input
                    className="field2"
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    placeholder="Tulis deskripsi pengeluaran…"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="mb-1 block text-[11px] font-medium muted">Qty</label>
                  <input
                    type="number"
                    min={1}
                    className="field2"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium muted">Nominal</label>
                  <input
                    type="number"
                    min={1}
                    className="field2"
                    value={nominal}
                    onChange={(e) => setNominal(e.target.value)}
                    placeholder="Rp"
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] soft">
                  Total baris baru: <b className="tx-gold">{formatRupiah(rowTotal)}</b> · Total Pengajuan menjadi{" "}
                  <b className="tx-gold">{formatRupiah(r.nominal + rowTotal)}</b>
                </p>
                <div className="flex flex-wrap gap-2">
                  <BurstButton variant="green" size="sm" onClick={() => void addItem()} disabled={busy}>
                    {busy ? "Menyimpan…" : "✔ Tambah Baris"}
                  </BurstButton>
                  <PressButton variant="ghost" size="sm" onClick={() => setAdding(false)} disabled={busy}>
                    Batal
                  </PressButton>
                </div>
              </div>
            </div>
          ) : null}

          {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PressButton
              variant="gold"
              size="sm"
              onClick={() => setAdding((v) => !v)}
              disabled={busy || r.items.length >= 10}
            >
              + Tambah Jenis Pengeluaran
            </PressButton>
            {allComplete ? (
              <BurstButton variant="green" size="sm" onClick={() => onPreview(r)}>
                👁 View PDF
              </BurstButton>
            ) : (
              <span className="text-[11px] soft">
                Lengkapi semua baris (upload bukti atau tulis alasan) agar tombol View PDF muncul.
              </span>
            )}
            <span className="ml-auto text-[11px] soft">{r.items.length}/10 baris</span>
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-500">
            Bukti pengeluaran sudah di-Submit. Menunggu <b>Proof Confirmed</b> dari HRD/Finance.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <BurstButton variant="green" size="sm" onClick={() => onPreview(r)}>
              👁 View PDF
            </BurstButton>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overlay View PDF: Submit, Back, Reimburse Form
// ---------------------------------------------------------------------------
function WorkerProofPdfOverlay({
  r,
  onClose,
  onChanged,
  notify,
}: {
  r: AppRequest;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
  notify: Notify;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [showReimburse, setShowReimburse] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const editable = r.status === "pending_proof";
  const canReimburse = editable && r.nominal > r.totalAwal;
  const selectedTotal = r.items
    .filter((it) => selected.includes(it.id))
    .reduce((sum, it) => sum + it.nominal, 0);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setMsg(null);
  }

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${r.id}/proof-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal Submit.", tone: "error" });
        return;
      }
      notify(`Pengajuan ${r.no} di-Submit. Menunggu Proof Confirmed dari HRD/Finance.`, "ok");
      await onChanged();
      onClose();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function processReimburse() {
    if (selected.length === 0) {
      setMsg({ text: "Pilih minimal 1 baris untuk di-Reimburse.", tone: "error" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${r.id}/proof-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reimburse", itemIds: selected }),
      });
      const data = (await res.json()) as { ok?: boolean; nomor?: string; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal membuat Reimburse Form.", tone: "error" });
        return;
      }
      notify(
        `Form Reimburse ${data.nomor ?? ""} dibuat. Pengajuan Budgeting ${r.no} selesai (Proses Reimbuse ${data.nomor ?? ""}).`,
        "ok",
      );
      await onChanged();
      onClose();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 px-3 py-4 backdrop-blur-sm sm:px-6 sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF ${r.no}`}
      onClick={onClose}
    >
      <div
        className="panel-solid mx-auto w-full max-w-5xl p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.18em] tx-gold uppercase">View PDF</p>
            <h3 className="font-display text-xl font-bold">{r.no}</h3>
            <p className="mt-0.5 text-[11px] soft">
              {r.nama} · {r.divisi} · {formatRupiah(r.nominal)} · {statusLabel(r)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn3d ghost sm" aria-label="Tutup View PDF">
            ✕
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PressButton variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            ← Back
          </PressButton>
          {canReimburse ? (
            <PressButton
              variant="gold"
              size="sm"
              onClick={() => {
                setShowReimburse((v) => !v);
                setMsg(null);
              }}
              disabled={busy}
            >
              🧾 Reimburse Form
            </PressButton>
          ) : null}
          {editable ? (
            <BurstButton variant="green" size="sm" onClick={() => void submit()} disabled={busy}>
              {busy ? "Menyimpan…" : "✔ Submit"}
            </BurstButton>
          ) : null}
          <a
            href={`/api/files/${r.pdfFileId}?download=1`}
            download={`${r.no.replace(/\//g, "-")}.pdf`}
            className="btn3d ghost sm ml-auto"
          >
            ⬇ Download PDF
          </a>
        </div>

        {!editable ? (
          <p className="mt-2 text-[11px] soft">
            Pengajuan sudah di-Submit dan menunggu Proof Confirmed dari HRD/Finance. Klik Back untuk kembali.
          </p>
        ) : null}

        {canReimburse && !showReimburse ? (
          <p className="mt-2 text-[11px] soft">
            Total Pengajuan sekarang {formatRupiah(r.nominal)} lebih besar dari Total Pengajuan sebelumnya{" "}
            {formatRupiah(r.totalAwal)}. Klik <b>Reimburse Form</b> untuk memilih baris yang mau di-Reimburse.
          </p>
        ) : null}

        {showReimburse ? (
          <div className="mt-3 rounded-2xl border border-gold/30 bg-gold/5 p-3">
            <p className="text-xs font-semibold">
              Reimburse Form — Total sekarang {formatRupiah(r.nominal)} &gt; Total sebelumnya{" "}
              {formatRupiah(r.totalAwal)}
            </p>
            <p className="mt-1 text-[11px] soft">
              Klik baris yang mau dilakukan Reimburse. Form Reimburse baru dibuat dengan nomor baru, dan
              Pengajuan Budgeting otomatis selesai.
            </p>
            <div className="mt-2 space-y-1.5">
              {r.items.map((it, i) => {
                const active = selected.includes(it.id);
                const done = Boolean(it.reimburseNomor);
                return (
                  <button
                    key={it.id}
                    type="button"
                    disabled={busy || done}
                    onClick={() => toggle(it.id)}
                    aria-pressed={active}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[11px] transition-colors disabled:opacity-60"
                    style={{
                      borderColor: active ? "var(--gold)" : "var(--line)",
                      background: active ? "rgba(246,181,30,0.12)" : "transparent",
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {active ? "☑" : "☐"} Baris {i + 1} · {it.jenis} — {it.deskripsi}
                      </span>
                      <span className="block soft">
                        {formatTanggal(it.tanggal)} · Qty {it.qty} · {formatRupiah(it.nominal)}
                        {done ? ` · Sudah Proses Reimbuse ${it.reimburseNomor}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tx-gold">{formatRupiah(it.nominal)}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] soft">
                {selected.length} baris dipilih · Total {formatRupiah(selectedTotal)}
              </p>
              <div className="flex flex-wrap gap-2">
                <BurstButton
                  variant="green"
                  size="sm"
                  onClick={() => void processReimburse()}
                  disabled={busy || selected.length === 0}
                >
                  {busy ? "Memproses…" : "✔ Proses Reimburse"}
                </BurstButton>
                <PressButton variant="ghost" size="sm" onClick={() => setShowReimburse(false)} disabled={busy}>
                  Tutup daftar
                </PressButton>
              </div>
            </div>
          </div>
        ) : null}

        {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}

        <div className="mt-4">
          {r.pdfFileId ? (
            <PdfCanvasPreview key={`${r.id}-${r.pdfFileId}`} fileId={r.pdfFileId} title={r.no} />
          ) : (
            <p className="text-sm muted">PDF belum tersedia.</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pekerja — Pengajuan Budgeting & Pending - Bukti Pengeluaran Budgeting
// ---------------------------------------------------------------------------
export function WorkerBudgetPanel({
  user,
  requests,
  mode,
  onChanged,
}: {
  user: AppUser;
  requests: AppRequest[];
  mode: "approve_budgeting" | "pending_proof";
  onChanged: () => Promise<void> | void;
}) {
  const [targetId, setTargetId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const mine = requests.filter((r) => r.ownerId === user.id && r.kategori === "Budgeting");
  const rows =
    mode === "pending_proof"
      ? mine.filter((r) => r.status === "pending_proof" || r.status === "proof_uploaded")
      : mine.filter((r) => r.status === "pending_proof" || r.status === "proof_uploaded" || r.status === "done");
  const target = targetId ? mine.find((r) => r.id === targetId) ?? null : null;

  const notify: Notify = (text, tone) => setActionMsg({ text, tone });

  return (
    <div className="mt-5">
      {actionMsg ? <Toast message={actionMsg.text} tone={actionMsg.tone} /> : null}

      {mode === "approve_budgeting" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <CounterCard
              label="Pengajuan Budgeting"
              value={rows.length}
              hint="Pengajuan Budgeting yang sudah di-approve HRD/Finance"
              tone="green"
            />
            <CounterCard
              label="Pending - Bukti Pengeluaran Budgeting"
              value={rows.filter((r) => r.status === "pending_proof").length}
              hint="Wajib upload bukti pengeluaran di menu Pending - Bukti Pengeluaran Budgeting"
              tone="red"
            />
            <CounterCard
              label="Selesai"
              value={rows.filter((r) => r.status === "done").length}
              hint="Proof sudah dikonfirmasi HRD/Finance"
            />
          </div>
          <div className="panel-solid mt-4 overflow-hidden">
            <div className="border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
              <h2 className="font-display text-base font-bold">
                Pengajuan Budgeting <span className="text-xs font-normal soft">({rows.length} data)</span>
              </h2>
              <p className="mt-1 text-[11px] soft">
                Setelah HRD/Finance melakukan Approval, status berubah menjadi{" "}
                <b>Pending - Bukti Pengeluaran Budgeting</b>. Buka menu{" "}
                <b>Pending - Bukti Pengeluaran Budgeting</b> untuk mengupload bukti pengeluaran.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="dash-table min-w-[850px]">
                <thead>
                  <tr>
                    <th>Nomer Form</th>
                    <th>Tanggal</th>
                    <th>Keperluan</th>
                    <th>Total Nominal</th>
                    <th>Status</th>
                    <th>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-sm soft">
                        Belum ada pengajuan Budgeting yang di-approve.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
                          <p className="mt-0.5 text-[10.5px] soft">{r.nama}</p>
                        </td>
                        <td className="text-[0.78rem]">{formatTanggal(r.tanggalPengajuan)}</td>
                        <td className="text-[0.78rem]">{r.keperluan}</td>
                        <td className="whitespace-nowrap font-semibold">{formatRupiah(r.nominal)}</td>
                        <td>
                          <p className="text-[11px] font-medium">{statusLabel(r)}</p>
                          <div className="mt-1.5">
                            <ProgressIndicators request={r} />
                          </div>
                        </td>
                        <td>
                          {r.pdfFileId ? (
                            <button
                              type="button"
                              onClick={() => setTargetId(r.id)}
                              className="btn3d ghost sm"
                            >
                              👁 PDF
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <CounterCard
              label="Pending - Bukti Pengeluaran Budgeting"
              value={rows.filter((r) => r.status === "pending_proof").length}
              hint="Wajib upload bukti pengeluaran tiap baris Rencana Pengeluaran"
              tone="red"
            />
            <CounterCard
              label="Menunggu Proof Confirmed"
              value={rows.filter((r) => r.status === "proof_uploaded").length}
              hint="Bukti sudah di-Submit — menunggu Proof Confirmed HRD/Finance"
              tone="green"
            />
          </div>
          {rows.length === 0 ? (
            <div className="panel-solid mt-4 p-8 text-center text-sm soft">
              Tidak ada pengajuan Budgeting di Pending - Bukti Pengeluaran Budgeting.
            </div>
          ) : (
            rows.map((r) => (
              <BudgetProofCard
                key={`${r.id}-${r.status}`}
                r={r}
                onChanged={onChanged}
                onPreview={(req) => setTargetId(req.id)}
                notify={notify}
              />
            ))
          )}
        </>
      )}

      {target && target.pdfFileId ? (
        <WorkerProofPdfOverlay
          key={`${target.id}-${target.status}-${target.pdfFileId}`}
          r={target}
          onClose={() => {
            setTargetId(null);
            void onChanged();
          }}
          onChanged={onChanged}
          notify={notify}
        />
      ) : null}
    </div>
  );
}
