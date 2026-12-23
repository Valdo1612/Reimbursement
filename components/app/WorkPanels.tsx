"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { formatRupiah, formatTanggal, localIsoNow } from "@/lib/format";
import { statusLabel, type AppRequest, type AppUser, type Kategori } from "@/lib/types";
import { BurstButton, PressButton, ProgressIndicators, SideDrawer, Toast } from "./Ui";
import { PdfCanvasPreview } from "./ApprovalPanel";

// ---------------------------------------------------------------------------
// Helper: validasi file bukti (JPG/JPEG/PNG/PDF, maks. 4 MB)
// ---------------------------------------------------------------------------
function validateBukti(file: File): string | null {
  const okType =
    ["image/jpeg", "image/jpg", "image/png", "application/pdf"].includes(file.type) ||
    /\.(jpe?g|png|pdf)$/i.test(file.name);
  if (!okType) return "File harus berupa JPG/JPEG/PNG/PDF.";
  if (file.size > 4 * 1024 * 1024) return "Ukuran file maksimal 4 MB.";
  return null;
}

function PdfDrawer({
  request,
  onClose,
  proofDecision,
}: {
  request: AppRequest | null;
  onClose: () => void;
  proofDecision?: { onResult: (text: string, tone: "ok" | "error") => void };
}) {
  return (
    <SideDrawer
      open={Boolean(request)}
      onClose={onClose}
      title={`PDF — ${request?.no ?? ""}`}
      subtitle={
        request
          ? `${request.nama} · ${request.divisi} · ${request.kategori} · ${formatRupiah(request.nominal)}`
          : undefined
      }
      maxWidth="max-w-5xl"
    >
      {request?.pdfFileId ? (
        <div className="space-y-3">
          {proofDecision && request.kategori === "Budgeting" ? (
            <ProofDecisionBar request={request} onResult={proofDecision.onResult} />
          ) : null}
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/files/${request.pdfFileId}?download=1`}
              download={`${request.no.replace(/\//g, "-")}.pdf`}
              className="btn3d blue sm"
            >
              ⬇ Save As PDF
            </a>
            <a
              href={`/api/files/${request.pdfFileId}`}
              target="_blank"
              rel="noreferrer"
              className="btn3d ghost sm"
            >
              ↗ Buka tab baru
            </a>
          </div>
          <p className="text-[11px] muted">
            Status: {statusLabel(request)}
            {request.buktiTransferNama ? ` · Bukti Transfer: ${request.buktiTransferNama}` : ""}
          </p>
          <PdfCanvasPreview
            key={`${request.id}-${request.pdfFileId}`}
            fileId={request.pdfFileId}
            title={request.no}
          />
        </div>
      ) : (
        <p className="text-sm muted">PDF belum tersedia.</p>
      )}
    </SideDrawer>
  );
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
// HRD/Finance — Upload Bukti Transfer (Reimburse)
// ---------------------------------------------------------------------------
function TransferRow({ r, onChanged, onPreview }: { r: AppRequest; onChanged: () => Promise<void> | void; onPreview: (r: AppRequest) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const waiting = r.status === "approved_finance";

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setErr(null);
    setMsg(null);
    if (!f) {
      setFile(null);
      return;
    }
    const bad = validateBukti(f);
    if (bad) {
      setErr(bad);
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(f);
  }

  async function upload() {
    if (!file) {
      setErr("Pilih file Bukti Transfer terlebih dahulu.");
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("bukti", file);
      fd.set("at", localIsoNow());
      const res = await fetch(`/api/requests/${r.id}/transfer`, { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan Bukti Transfer.", tone: "error" });
        return;
      }
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setMsg({ text: "Bukti Transfer tersimpan di PDF (watermark PAID). Status pengajuan menjadi Selesai.", tone: "ok" });
      await onChanged();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr>
      <td>
        <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
        <p className="mt-1 text-[11px] soft">{formatTanggal(r.tanggalPengajuan)}</p>
      </td>
      <td>
        <p className="font-medium">{r.nama}</p>
        <p className="text-[11px] soft">{r.divisi}</p>
      </td>
      <td className="whitespace-nowrap font-semibold">{formatRupiah(r.nominal)}</td>
      <td>
        <p className="text-[11px] font-medium">{statusLabel(r)}</p>
        {r.buktiTransferNama ? (
          <p className="mt-0.5 text-[10.5px] text-emerald-500">Bukti: {r.buktiTransferNama}</p>
        ) : null}
      </td>
      <td>
        {r.pdfFileId ? (
          <button
            type="button"
            onClick={() => onPreview(r)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-semibold tx-gold transition-colors"
            style={{ borderColor: "var(--line)", background: "rgba(246,181,30,0.07)" }}
          >
            👁 PDF {r.no}
          </button>
        ) : (
          <span className="text-[11px] soft">PDF belum ada</span>
        )}
      </td>
      <td>
        {waiting ? (
          <div className="min-w-[240px] space-y-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,application/pdf"
              onChange={pick}
              aria-label={`Bukti Transfer ${r.no}`}
              className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
            />
            {file ? <p className="text-[10.5px] text-emerald-500">Dipilih: {file.name}</p> : null}
            {err ? <p className="text-[10.5px] text-red-400">{err}</p> : null}
            <BurstButton variant="green" size="sm" onClick={() => void upload()} disabled={busy || !file}>
              {busy ? "Menyimpan…" : "⬆ Upload Bukti Transfer"}
            </BurstButton>
            {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}
          </div>
        ) : (
          <span className="text-[11px] text-emerald-500">Selesai — bukti transfer sudah diunggah.</span>
        )}
      </td>
    </tr>
  );
}

export function TransferUploadPanel({
  requests,
  onChanged,
}: {
  requests: AppRequest[];
  onChanged: () => Promise<void> | void;
}) {
  const [target, setTarget] = useState<AppRequest | null>(null);
  const rows = requests
    .filter((r) => r.kategori === "Reimburse" && (r.status === "approved_finance" || r.status === "done"))
    .sort((a, b) => (a.status === "approved_finance" ? -1 : 1) - (b.status === "approved_finance" ? -1 : 1));
  const waiting = rows.filter((r) => r.status === "approved_finance").length;
  const done = rows.filter((r) => r.status === "done").length;

  return (
    <div className="mt-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <CounterCard
          label="Menunggu Bukti Transfer"
          value={waiting}
          hint="Pengajuan Reimburse yang sudah di-approve HRD & Finance"
        />
        <CounterCard label="Selesai" value={done} hint="Bukti transfer sudah diunggah ke PDF" tone="green" />
        <CounterCard
          label="Total Data"
          value={rows.length}
          hint="Upload bukti (JPG/JPEG/PNG/PDF) agar status pengajuan menjadi Selesai"
        />
      </div>

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <h2 className="font-display text-base font-bold">
            Upload Bukti Transfer{" "}
            <span className="text-xs font-normal soft">({rows.length} data)</span>
          </h2>
          <p className="mt-1 text-[11px] soft">
            Setelah diupload, file masuk ke halaman berikutnya PDF dengan watermark <b>PAID</b>, dan pengajuan
            Reimburse dinyatakan Selesai.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[1000px]">
            <thead>
              <tr>
                <th>Nomer Form</th>
                <th>Nama</th>
                <th>Total Nominal</th>
                <th>Status</th>
                <th>PDF Receipt</th>
                <th>Upload Bukti Transfer (JPG/JPEG/PNG/PDF)</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm soft">
                    Belum ada pengajuan Reimburse yang menunggu Bukti Transfer.
                  </td>
                </tr>
              ) : (
                rows.map((r) => <TransferRow key={r.id} r={r} onChanged={onChanged} onPreview={setTarget} />)
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PdfDrawer request={target} onClose={() => setTarget(null)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// HRD/Finance — Pending - Bukti bayar Budgeting + CONFIRM PROOF
// ---------------------------------------------------------------------------
/**
 * Tombol Valid / Not Valid di atas PDF (khusus HRD/Finance, Budgeting).
 * - Sebelum user upload bukti: tidak ada aksi, hanya lihat PDF.
 * - Setelah user upload bukti: Valid = Selesai, Not Valid = kembalikan ke user dengan alasan wajib.
 */
function ProofDecisionBar({
  request,
  onResult,
}: {
  request: AppRequest;
  onResult: (text: string, tone: "ok" | "error") => void;
}) {
  const [mode, setMode] = useState<"valid" | "not_valid" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  if (request.status === "pending_proof") {
    return (
      <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[11px] leading-relaxed text-amber-500">
        User belum mengupload bukti pembayaran. HRD&amp;GA / Finance hanya dapat melihat file PDF ini sampai bukti
        diupload.
      </div>
    );
  }
  if (request.status !== "proof_uploaded") return null;

  async function submitValid() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/confirm-proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ at: localIsoNow() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan Valid.", tone: "error" });
        return;
      }
      onResult(`Pengajuan ${request.no} Valid dan Selesai.`, "ok");
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function submitNotValid() {
    if (!reason.trim()) {
      setMsg({ text: "Alasan Not Valid wajib diisi.", tone: "error" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${request.id}/reject-proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim(), at: localIsoNow() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan Not Valid.", tone: "error" });
        return;
      }
      onResult(`Pengajuan ${request.no} Not Valid dan dikembalikan ke user.`, "ok");
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/5 p-3">
      <p className="text-[11px] leading-relaxed muted">
        Periksa PDF di bawah. Klik <b>Valid</b> bila pengajuan Budgeting sudah sesuai dan Selesai. Klik{" "}
        <b>Not Valid</b> bila ada ketidakcocokan — pengajuan akan dikembalikan ke user yang mengajukan.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <BurstButton
          variant="green"
          size="sm"
          onClick={() => {
            setMode("valid");
            setMsg(null);
          }}
          disabled={busy}
        >
          ✔ Valid
        </BurstButton>
        <PressButton
          size="sm"
          variant="red"
          onClick={() => {
            setMode("not_valid");
            setMsg(null);
          }}
          disabled={busy}
        >
          ✕ Not Valid
        </PressButton>
      </div>

      {mode === "valid" ? (
        <div
          className="mt-3 rounded-xl border p-3"
          style={{ borderColor: "var(--line)" }}
        >
          <p className="text-xs">
            Yakin <b>Valid</b>? Pengajuan Budgeting <b className="font-mono">{request.no}</b> akan dinyatakan
            sesuai dan <b>Selesai</b>.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <PressButton size="sm" variant="green" onClick={() => void submitValid()} disabled={busy}>
              {busy ? "Menyimpan…" : "Ya, Valid"}
            </PressButton>
            <PressButton size="sm" variant="ghost" onClick={() => setMode(null)} disabled={busy}>
              Batal
            </PressButton>
          </div>
        </div>
      ) : null}

      {mode === "not_valid" ? (
        <div className="mt-3 rounded-xl border border-red-400/35 p-3">
          <label htmlFor="proof-not-valid-reason" className="mb-1 block text-[11px] font-semibold text-red-400">
            Alasan Not Valid <span className="text-red-400">*</span> (wajib diisi)
          </label>
          <textarea
            id="proof-not-valid-reason"
            className="field2 min-h-[72px]"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setMsg(null);
            }}
            placeholder="Contoh: Bukti pembayaran tidak sesuai dengan jumlah nominal yang di ajukan"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <PressButton
              size="sm"
              variant="red"
              onClick={() => void submitNotValid()}
              disabled={busy || !reason.trim()}
            >
              {busy ? "Mengirim…" : "Kirim Not Valid"}
            </PressButton>
            <PressButton size="sm" variant="ghost" onClick={() => setMode(null)} disabled={busy}>
              Batal
            </PressButton>
          </div>
        </div>
      ) : null}

      {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}
    </div>
  );
}

export function BudgetProofPanel({
  requests,
  onChanged,
}: {
  requests: AppRequest[];
  onChanged: () => Promise<void> | void;
}) {
  const [target, setTarget] = useState<AppRequest | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const rows = requests.filter(
    (r) => r.kategori === "Budgeting" && (r.status === "pending_proof" || r.status === "proof_uploaded"),
  );
  const waiting = rows.filter((r) => r.status === "pending_proof").length;
  const ready = rows.filter((r) => r.status === "proof_uploaded").length;

  return (
    <div className="mt-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <CounterCard
          label="Pending Proof Required"
          value={waiting}
          hint="Menunggu user mengupload bukti pengeluaran"
          tone="red"
        />
        <CounterCard
          label="Siap CONFIRM PROOF"
          value={ready}
          hint="User sudah mengupload bukti — cek PDF lalu klik CONFIRM PROOF"
          tone="green"
        />
        <CounterCard label="Total Data" value={rows.length} hint="Pengajuan Budgeting yang sudah di-approve" />
      </div>

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <h2 className="font-display text-base font-bold">
            Pending - Bukti bayar Budgeting{" "}
            <span className="text-xs font-normal soft">({rows.length} data)</span>
          </h2>
          <p className="mt-1 text-[11px] soft">
            Lihat PDF untuk memeriksa bukti pengeluaran dari user. Bila bukti sudah diupload, tombol <b>Valid</b>{" "}
            dan <b>Not Valid</b> muncul di atas PDF. <b>Valid</b> = sesuai dan Selesai; <b>Not Valid</b> = kembalikan
            ke user dengan alasan.
          </p>
        </div>
        {actionMsg ? (
          <div className="border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
            <Toast message={actionMsg.text} tone={actionMsg.tone} />
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[1000px]">
            <thead>
              <tr>
                <th>Nomer Form</th>
                <th>Nama</th>
                <th>Divisi/Departement</th>
                <th>Total Nominal</th>
                <th>Status</th>
                <th>PDF Receipt</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm soft">
                    Tidak ada pengajuan Budgeting di Pending Proof Required.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
                      <p className="mt-1 text-[11px] soft">{formatTanggal(r.tanggalPengajuan)}</p>
                    </td>
                    <td>
                      <p className="font-medium">{r.nama}</p>
                      <p className="text-[11px] soft">@{r.ownerUsername}</p>
                    </td>
                    <td className="text-[0.8rem]">{r.divisi}</td>
                    <td className="whitespace-nowrap font-semibold">{formatRupiah(r.nominal)}</td>
                    <td>
                      <span className={`chip ${r.status === "proof_uploaded" ? "chip-gold" : "chip-blue"}`}>
                        {statusLabel(r)}
                      </span>
                      {r.buktiTransferNama ? (
                        <p className="mt-1 text-[10.5px] soft">Transfer: {r.buktiTransferNama}</p>
                      ) : null}
                    </td>
                    <td>
                      {r.pdfFileId ? (
                        <button
                          type="button"
                          onClick={() => setTarget(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-semibold tx-gold transition-colors"
                          style={{ borderColor: "var(--line)", background: "rgba(246,181,30,0.07)" }}
                        >
                          👁 PDF {r.no}
                        </button>
                      ) : (
                        <span className="text-[11px] soft">PDF belum ada</span>
                      )}
                    </td>
                    <td>
                      {r.status === "proof_uploaded" ? (
                        <span className="text-[11px] soft">
                          Bukti sudah diupload — buka <b>PDF</b> untuk klik <b>Valid</b> / <b>Not Valid</b>.
                        </span>
                      ) : (
                        <span className="text-[11px] soft">
                          Menunggu user mengupload bukti pengeluaran. Hanya dapat melihat PDF.
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PdfDrawer
        request={target}
        onClose={() => setTarget(null)}
        proofDecision={{
          onResult: (text, tone) => {
            setActionMsg({ text, tone });
            setTarget(null);
            void onChanged();
          },
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// HRD/Finance — Selesai (lihat & download PDF)
// ---------------------------------------------------------------------------
export function DonePanel({ requests }: { requests: AppRequest[] }) {
  const [filter, setFilter] = useState<"all" | Kategori>("all");
  const [target, setTarget] = useState<AppRequest | null>(null);
  const rows = requests.filter(
    (r) => r.status === "done" && (filter === "all" || r.kategori === filter),
  );

  return (
    <div className="mt-5">
      <div className="panel-solid overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <h2 className="font-display text-base font-bold">
            Selesai <span className="text-xs font-normal soft">({rows.length} data)</span>
          </h2>
          <div className="ml-auto flex flex-wrap gap-2">
            {(["all", "Reimburse", "Budgeting"] as const).map((f) => (
              <PressButton
                key={f}
                size="sm"
                variant={filter === f ? "gold" : "ghost"}
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "Semua" : f}
              </PressButton>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[950px]">
            <thead>
              <tr>
                <th>Nomer Form</th>
                <th>Nama</th>
                <th>Kategori</th>
                <th>Total Nominal</th>
                <th>Status</th>
                <th>PDF</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm soft">
                    Belum ada pengajuan Selesai.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
                      <p className="mt-1 text-[11px] soft">{formatTanggal(r.tanggalPengajuan)}</p>
                    </td>
                    <td>
                      <p className="font-medium">{r.nama}</p>
                      <p className="text-[11px] soft">{r.divisi}</p>
                    </td>
                    <td>
                      <span className={`chip ${r.kategori === "Reimburse" ? "chip-blue" : "chip-violet"}`}>
                        {r.kategori}
                      </span>
                    </td>
                    <td className="whitespace-nowrap font-semibold">{formatRupiah(r.nominal)}</td>
                    <td className="text-[11px]">{statusLabel(r)}</td>
                    <td>
                      {r.pdfFileId ? (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTarget(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-semibold tx-gold transition-colors"
                            style={{ borderColor: "var(--line)", background: "rgba(246,181,30,0.07)" }}
                          >
                            👁 PDF
                          </button>
                          <a
                            href={`/api/files/${r.pdfFileId}?download=1`}
                            download={`${r.no.replace(/\//g, "-")}.pdf`}
                            className="btn3d ghost sm"
                          >
                            ⬇ Download
                          </a>
                        </div>
                      ) : (
                        <span className="text-[11px] soft">PDF belum ada</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PdfDrawer request={target} onClose={() => setTarget(null)} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pekerja — Approve Budgeting & Pending Proof Required
// ---------------------------------------------------------------------------
function BudgetProofUploadRow({
  r,
  onChanged,
  onPreview,
}: {
  r: AppRequest;
  onChanged: () => Promise<void> | void;
  onPreview: (r: AppRequest) => void;
}) {
  const [files, setFiles] = useState<(File | null)[]>(() => r.items.map(() => null));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const needUpload = r.status === "pending_proof";

  function pick(idx: number, e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setErr(null);
    setMsg(null);
    if (!f) {
      setFiles((prev) => prev.map((p, i) => (i === idx ? null : p)));
      return;
    }
    const bad = validateBukti(f);
    if (bad) {
      setErr(`Baris ${idx + 1}: ${bad}`);
      e.target.value = "";
      setFiles((prev) => prev.map((p, i) => (i === idx ? null : p)));
      return;
    }
    setFiles((prev) => {
      const next = r.items.map((_, i) => prev[i] ?? null);
      next[idx] = f;
      return next;
    });
  }

  async function upload() {
    if (r.items.some((_, i) => !files[i])) {
      setErr("Semua baris Rencana Pengeluaran wajib diupload buktinya.");
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("count", String(r.items.length));
      r.items.forEach((_, i) => {
        const f = files[i];
        if (f) fd.set(`proof_${i}`, f);
      });
      const res = await fetch(`/api/requests/${r.id}/proof`, { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan bukti pengeluaran.", tone: "error" });
        return;
      }
      setFiles(r.items.map(() => null));
      inputsRef.current.forEach((el) => {
        if (el) el.value = "";
      });
      setMsg({
        text: "Bukti pengeluaran tersimpan di PDF. Watermark PROOF REQUIRED hilang. Menunggu CONFIRM PROOF dari HRD/Finance.",
        tone: "ok",
      });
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
            <>
              <button
                type="button"
                onClick={() => onPreview(r)}
                className="btn3d ghost sm"
              >
                👁 PDF
              </button>
              <a
                href={`/api/files/${r.pdfFileId}?download=1`}
                download={`${r.no.replace(/\//g, "-")}.pdf`}
                className="btn3d ghost sm"
              >
                ⬇ Download
              </a>
            </>
          ) : null}
        </div>
      </div>

      {r.status === "pending_proof" && r.proofRejectReason ? (
        <p className="mt-3 rounded-xl border border-red-400/40 bg-red-400/10 px-3 py-2 text-[11px] leading-relaxed text-red-400">
          <b>Not Valid{r.proofRejectBy ? ` oleh ${r.proofRejectBy}` : ""}.</b> {r.proofRejectReason}. Silakan
          upload ulang bukti pengeluaran yang sesuai.
        </p>
      ) : null}

      {needUpload ? (
        <>
          <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-500">
            <b>Pending Proof Required.</b> Upload bukti pengeluaran untuk setiap baris Rencana Pengeluaran
            (JPG/JPEG/PNG/PDF, maks. 4 MB). Setelah semua diupload, watermark PROOF REQUIRED pada PDF otomatis
            hilang.
          </p>
          <div className="mt-3 space-y-2">
            {r.items.map((it, i) => (
              <div
                key={it.id}
                className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_260px] sm:items-center"
                style={{ borderColor: "var(--line)" }}
              >
                <div>
                  <p className="text-[11px] font-semibold tracking-wider uppercase soft">Baris {i + 1}</p>
                  <p className="text-sm font-medium">
                    {it.jenis} — {it.deskripsi}
                  </p>
                  <p className="text-[11px] soft">
                    {formatTanggal(it.tanggal)} · Qty {it.qty} · {formatRupiah(it.nominal)} · Bukti:{" "}
                    {it.buktiNama || "-"}
                  </p>
                </div>
                <input
                  ref={(el) => {
                    inputsRef.current[i] = el;
                  }}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,application/pdf"
                  aria-label={`Bukti baris ${i + 1}`}
                  onChange={(e) => pick(i, e)}
                  className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
                />
              </div>
            ))}
          </div>
          {err ? <Toast message={err} tone="error" /> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <BurstButton variant="green" onClick={() => void upload()} disabled={busy}>
              {busy ? "Menyimpan…" : "⬆ Upload Bukti Pengeluaran"}
            </BurstButton>
            <span className="text-[11px] soft">
              {files.filter(Boolean).length}/{r.items.length} file dipilih
            </span>
          </div>
        </>
      ) : (
        <p className="mt-3 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-500">
          Bukti pengeluaran sudah diupload. Menunggu HRD/Finance menekan <b>CONFIRM PROOF</b>.
        </p>
      )}

      {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}
    </div>
  );
}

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
  const [target, setTarget] = useState<AppRequest | null>(null);
  const mine = requests.filter((r) => r.ownerId === user.id && r.kategori === "Budgeting");
  const rows =
    mode === "pending_proof"
      ? mine.filter((r) => r.status === "pending_proof" || r.status === "proof_uploaded")
      : mine.filter((r) => r.status === "pending_proof" || r.status === "proof_uploaded" || r.status === "done");

  return (
    <div className="mt-5">
      {mode === "approve_budgeting" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <CounterCard
              label="Approve Budgeting"
              value={rows.length}
              hint="Pengajuan Budgeting yang sudah di-approve HRD/Finance"
              tone="green"
            />
            <CounterCard
              label="Pending Proof Required"
              value={rows.filter((r) => r.status === "pending_proof").length}
              hint="Wajib upload bukti pengeluaran di menu Pending Proof Required"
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
                Approve Budgeting <span className="text-xs font-normal soft">({rows.length} data)</span>
              </h2>
              <p className="mt-1 text-[11px] soft">
                Setelah HRD/Finance melakukan Approval, status berubah menjadi <b>Pending Proof Required</b>.
                Buka menu <b>Pending Proof Required</b> untuk mengupload bukti pengeluaran.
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
                              onClick={() => setTarget(r)}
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
              label="Pending Proof Required"
              value={rows.filter((r) => r.status === "pending_proof").length}
              hint="Wajib upload bukti pengeluaran tiap baris Rencana Pengeluaran"
              tone="red"
            />
            <CounterCard
              label="Menunggu CONFIRM PROOF"
              value={rows.filter((r) => r.status === "proof_uploaded").length}
              hint="Bukti sudah diupload — menunggu konfirmasi HRD/Finance"
              tone="green"
            />
          </div>
          {rows.length === 0 ? (
            <div className="panel-solid mt-4 p-8 text-center text-sm soft">
              Tidak ada pengajuan Budgeting di Pending Proof Required.
            </div>
          ) : (
            rows.map((r) => (
              <BudgetProofUploadRow
                key={`${r.id}-${r.status}`}
                r={r}
                onChanged={onChanged}
                onPreview={setTarget}
              />
            ))
          )}
        </>
      )}

      <PdfDrawer request={target} onClose={() => setTarget(null)} />
    </div>
  );
}
