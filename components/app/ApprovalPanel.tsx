"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { formatRupiah, formatTanggal, localIsoNow } from "@/lib/format";
import { roleLabel, type AppRequest, type Kategori } from "@/lib/types";
import {
  ApproveFlipButton,
  ConfirmDialog,
  HiddenMoney,
  PressButton,
  SideDrawer,
  Toast,
} from "./Ui";

type Stage = "hrd" | "finance" | "hrd_finance";
type ConfirmState = { kind: "approve" | "reject" | "resubmit"; ids: string[]; bulk: boolean };

function CounterCard({
  label,
  value,
  hint,
  tone = "gold",
  money,
}: {
  label: string;
  value?: number;
  hint: string;
  tone?: "gold" | "green" | "red";
  money?: number;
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
      <p className="mt-2 font-display text-3xl font-bold tx-gold">
        {money !== undefined ? <HiddenMoney value={money} /> : value}
      </p>
      <p className="mt-1 text-[11px] leading-snug soft">{hint}</p>
    </div>
  );
}

async function savePdfAsPict(fileId: string, fileName: string): Promise<string | null> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ url: `/api/files/${fileId}` }).promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return "Canvas tidak tersedia.";
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return "Gagal membuat gambar.";
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName.replace(/\.pdf$/i, "") + ".png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Gagal mengubah PDF ke gambar.";
  }
}

/** Pratinjau PDF dirender ke canvas (iframe diblokir X-Frame-Options: DENY). */
export function PdfCanvasPreview({ fileId, title }: { fileId: string; title: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy?: () => Promise<void> } | null = null;
    setError(null);
    setLoading(true);
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument({ url: `/api/files/${fileId}` });
        task = loadingTask as unknown as { destroy?: () => Promise<void> };
        const loaded = await loadingTask.promise;
        if (cancelled) return;
        const host = hostRef.current;
        if (!host) return;
        host.innerHTML = "";
        for (let i = 1; i <= loaded.numPages; i++) {
          if (cancelled) return;
          const page = await loaded.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const available = Math.max(320, host.clientWidth || 900);
          const viewport = page.getViewport({ scale: Math.min(2, available / base.width) });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "w-full rounded-xl border bg-white shadow-lg";
          canvas.setAttribute("aria-label", `${title} halaman ${i}`);
          host.appendChild(canvas);
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoading(false);
          setError(err instanceof Error ? err.message : "Gagal memuat PDF.");
        }
      }
    })();
    return () => {
      cancelled = true;
      try {
        void task?.destroy?.();
      } catch {
        // abaikan
      }
    };
  }, [fileId, title]);

  return (
    <div className="space-y-3">
      {loading ? <p className="text-xs muted">Memuat PDF…</p> : null}
      {error ? <Toast message={`Gagal memuat PDF: ${error}`} tone="error" /> : null}
      <div ref={hostRef} className="space-y-3" />
    </div>
  );
}

/**
 * Panel Approval & Reject untuk HRD / Finance (Flowchart 4).
 */
export default function ApprovalPanel({
  role,
  menuKey,
  requests,
  onChanged,
}: {
  role: Stage;
  menuKey: "approval" | "reject";
  requests: AppRequest[];
  onChanged: () => Promise<void> | void;
}) {
  const [filter, setFilter] = useState<"all" | Kategori>(menuKey === "reject" ? "Reimburse" : "all");
  const [queryNama, setQueryNama] = useState("");
  const [queryDivisi, setQueryDivisi] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [approvalFile, setApprovalFile] = useState<File | null>(null);
  const [approvalFileErr, setApprovalFileErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [pdfTarget, setPdfTarget] = useState<AppRequest | null>(null);
  const [pictMsg, setPictMsg] = useState<string | null>(null);

  useEffect(() => {
    setFilter(menuKey === "reject" ? "Reimburse" : "all");
    setSelected(new Set());
    setConfirm(null);
  }, [menuKey, role]);

  function openConfirm(state: ConfirmState) {
    setApprovalFile(null);
    setApprovalFileErr(null);
    setConfirm(state);
  }

  // HRD & Finance: satu akun menangani tahap HRD (pending_hrd) lalu Finance (pending_finance).
  const stages: string[] = useMemo(
    () =>
      role === "hrd"
        ? ["pending_hrd"]
        : role === "finance"
          ? ["pending_finance"]
          : ["pending_hrd", "pending_finance"],
    [role],
  );
  const rejectors: string[] = useMemo(
    () =>
      role === "hrd" ? ["HRD"] : role === "finance" ? ["Finance"] : ["HRD", "Finance"],
    [role],
  );

  const baseRows = useMemo(() => {
    if (menuKey === "approval") return requests.filter((r) => stages.includes(r.status));
    return requests.filter(
      (r) => r.status === "rejected" && r.rejectedBy !== null && rejectors.includes(r.rejectedBy),
    );
  }, [menuKey, requests, stages, rejectors]);

  const rows = useMemo(() => {
    const qn = queryNama.trim().toLowerCase();
    const qd = queryDivisi.trim().toLowerCase();
    return baseRows.filter((r) => {
      if (filter !== "all" && r.kategori !== filter) return false;
      if (qn && !r.nama.toLowerCase().includes(qn)) return false;
      if (qd && !r.divisi.toLowerCase().includes(qd)) return false;
      return true;
    });
  }, [baseRows, filter, queryNama, queryDivisi]);

  const visibleIds = rows.map((r) => r.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  // Approval Budgeting tahap Finance wajib menyertakan file Bukti Transfer.
  const confirmRows = confirm ? requests.filter((r) => confirm.ids.includes(r.id)) : [];
  const needsBukti =
    Boolean(confirm) &&
    menuKey === "approval" &&
    confirm?.kind === "approve" &&
    confirmRows.some((r) => r.kategori === "Budgeting" && r.status === "pending_finance");

  function onApprovalFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setApprovalFileErr(null);
    if (!file) {
      setApprovalFile(null);
      return;
    }
    const okType =
      ["image/jpeg", "image/jpg", "image/png", "application/pdf"].includes(file.type) ||
      /\.(jpe?g|png|pdf)$/i.test(file.name);
    if (!okType) {
      setApprovalFileErr("Bukti Transfer harus JPG/JPEG/PNG/PDF.");
      e.target.value = "";
      setApprovalFile(null);
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setApprovalFileErr("Ukuran Bukti Transfer maksimal 4 MB.");
      e.target.value = "";
      setApprovalFile(null);
      return;
    }
    setApprovalFile(file);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allChecked) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function applyConfirm() {
    if (!confirm) return;
    if (needsBukti && !approvalFile) {
      setApprovalFileErr("Bukti Transfer wajib diupload untuk Approval Budgeting.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      let action: "approve" | "reject" | "resubmit";
      if (menuKey === "reject") action = "resubmit";
      else action = confirm.kind;
      // Waktu lokal perangkat (ISO 8601 + offset) saat tombol konfirmasi dieksekusi.
      const at = localIsoNow();
      let res: Response;
      if (approvalFile || needsBukti) {
        const fd = new FormData();
        fd.set("ids", JSON.stringify(confirm.ids));
        fd.set("action", action);
        fd.set("at", at);
        if (approvalFile) fd.set("bukti", approvalFile);
        res = await fetch("/api/requests/bulk", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/requests/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: confirm.ids, action, at }),
        });
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        results?: { id: string; ok: boolean; error?: string }[];
      };
      if (!res.ok && data.error) {
        setMessage({ text: data.error, tone: "error" });
        return;
      }
      const failed = (data.results ?? []).filter((r) => !r.ok);
      const okCount = (data.results ?? []).filter((r) => r.ok).length;
      const who = roleLabel[role];
      const anyBudgetFinal =
        action === "approve" && confirmRows.some((r) => r.kategori === "Budgeting" && r.status === "pending_finance");
      const text =
        action === "approve"
          ? anyBudgetFinal
            ? `${okCount} pengajuan di-approve oleh ${who}. Pengajuan Budgeting masuk "Pending Proof Required for Budgeting".`
            : `${okCount} pengajuan di-approve oleh ${who}.`
          : action === "reject"
            ? `${okCount} pengajuan di-reject oleh ${who}. Status menjadi "Pengajuan di Tolak".`
            : `${okCount} pengajuan di-re-submit oleh ${who}. Status kembali PENDING.`;
      setMessage({
        text: failed.length > 0 ? `${text} ${failed.length} gagal: ${failed[0].error ?? "-"}` : text,
        tone: failed.length > 0 ? "error" : "ok",
      });
      setSelected(new Set());
      setConfirm(null);
      await onChanged();
    } catch {
      setMessage({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const question =
    confirm?.kind === "approve"
      ? confirm.bulk
        ? "Yakin kah Anda untuk meng-approve semua list ini ?"
        : "Yakin kah Anda untuk meng-approve list ini ?"
      : confirm?.kind === "reject"
        ? confirm.bulk
          ? "Yakin kah Anda untuk meng-reject semua list ini ?"
          : "Yakin kah Anda untuk meng-reject list ini ?"
        : confirm?.bulk
          ? "Yakin kah Anda untuk mengre-submit semua list ini ?"
          : "Yakin kah Anda untuk mengre-submit list ini ?";
  const confirmLabel =
    confirm?.kind === "approve" ? "Yes Accept" : confirm?.kind === "reject" ? "Yes Reject" : "Yes Re-Submit";

  return (
    <div className="mt-5">
      {menuKey === "approval" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CounterCard
            label="Need Reimburse Approve"
            value={baseRows.filter((r) => r.kategori === "Reimburse").length}
            hint="Pengajuan Reimburse yang sudah di-submit, menunggu approval tahap ini"
          />
          <CounterCard
            label="Need Budgeting Approve"
            value={baseRows.filter((r) => r.kategori === "Budgeting").length}
            hint="Pengajuan Budgeting yang sudah di-submit, menunggu approval tahap ini"
          />
          <CounterCard
            label="Reimbursement Approve"
            value={
              requests.filter(
                (r) =>
                  r.kategori === "Reimburse" &&
                  (r.status === "approved_finance" || r.status === "done"),
              ).length
            }
            hint="Sudah di-approve HRD dan Finance"
            tone="green"
          />
          <CounterCard
            label="Budgeting Approve"
            value={
              requests.filter(
                (r) =>
                  r.kategori === "Budgeting" &&
                  (r.status === "approved_finance" ||
                    r.status === "pending_proof" ||
                    r.status === "proof_uploaded" ||
                    r.status === "done"),
              ).length
            }
            hint="Sudah di-approve HRD dan Finance"
            tone="green"
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <CounterCard
            label="Pengajuan Reimburse di Tolak"
            value={baseRows.filter((r) => r.kategori === "Reimburse").length}
            hint="Pengajuan Reimburse yang ditolak — bisa di-re-submit"
            tone="red"
          />
          <CounterCard
            label="Pengajuan Budgeting di Tolak"
            value={baseRows.filter((r) => r.kategori === "Budgeting").length}
            hint="Pengajuan Budgeting yang ditolak — bisa di-re-submit"
            tone="red"
          />
          <CounterCard
            label="Total Nominal"
            money={rows.reduce((s, r) => s + r.nominal, 0)}
            hint="Klik ikon mata untuk menampilkan total nominal"
          />
        </div>
      )}

      {message ? <Toast message={message.text} tone={message.tone} /> : null}

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <span className="mr-1 text-[11px] font-semibold tracking-wider uppercase soft">Box Filter</span>
          {menuKey === "reject" ? (
            <>
              <PressButton
                size="sm"
                variant={filter === "Reimburse" ? "gold" : "ghost"}
                onClick={() => {
                  setFilter("Reimburse");
                  setSelected(new Set());
                }}
              >
                Pengajuan Reimburse di Tolak
              </PressButton>
              <PressButton
                size="sm"
                variant={filter === "Budgeting" ? "gold" : "ghost"}
                onClick={() => {
                  setFilter("Budgeting");
                  setSelected(new Set());
                }}
              >
                Pengajuan Budgeting di Tolak
              </PressButton>
            </>
          ) : (
            (["all", "Reimburse", "Budgeting"] as const).map((f) => (
              <PressButton
                key={f}
                size="sm"
                variant={filter === f ? "gold" : "ghost"}
                onClick={() => {
                  setFilter(f);
                  setSelected(new Set());
                }}
              >
                {f === "all" ? "Semua" : f}
              </PressButton>
            ))
          )}
          <span className="ml-auto text-[11px] soft">{rows.length} data</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
            <input type="checkbox" checked={allChecked} onChange={toggleAll} className="h-4 w-4 accent-[#f6b51e]" />
            Check seluruh list
          </label>
          <span className="text-[11px] soft">{selected.size} baris dipilih</span>
          {selected.size > 0 ? (
            <button type="button" onClick={() => setSelected(new Set())} className="text-[11px] soft underline-offset-2 hover:underline">
              Kosongkan pilihan
            </button>
          ) : null}
          {selected.size > 0 ? (
            <div className="ml-auto flex flex-wrap gap-2">
              {menuKey === "approval" ? (
                <>
                  <ApproveFlipButton
                    label={`Approve ${selected.size} list`}
                    onApprove={() => openConfirm({ kind: "approve", ids: [...selected], bulk: true })}
                  />
                  <PressButton
                    size="sm"
                    variant="red"
                    onClick={() => openConfirm({ kind: "reject", ids: [...selected], bulk: true })}
                  >
                    ✕ Reject {selected.size} list
                  </PressButton>
                </>
              ) : (
                <PressButton
                  size="sm"
                  variant="gold"
                  onClick={() => openConfirm({ kind: "resubmit", ids: [...selected], bulk: true })}
                >
                  ⟳ Cancel Reject {selected.size} list
                </PressButton>
              )}
            </div>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="dash-table min-w-[980px]">
            <thead>
              <tr>
                <th className="w-9">
                  <span className="sr-only">Pilih</span>
                </th>
                <th>Nomer Form</th>
                <th>
                  <span className="block">Nama</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari nama…"
                    value={queryNama}
                    onChange={(e) => setQueryNama(e.target.value)}
                    aria-label="Cari nama"
                  />
                </th>
                <th>
                  <span className="block">Divisi/Departement</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari divisi…"
                    value={queryDivisi}
                    onChange={(e) => setQueryDivisi(e.target.value)}
                    aria-label="Cari divisi"
                  />
                </th>
                <th>Kategori</th>
                <th>Total Nominal</th>
                <th>PDF Receipt</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm soft">
                    {menuKey === "approval"
                      ? "Tidak ada pengajuan yang menunggu approval Anda."
                      : "Tidak ada pengajuan yang ditolak pada tahap ini."}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const checked = selected.has(r.id);
                  return (
                    <tr key={r.id} style={checked ? { background: "rgba(246,181,30,0.06)" } : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(r.id)}
                          aria-label={`Pilih pengajuan ${r.no}`}
                          className="h-4 w-4 accent-[#f6b51e]"
                        />
                      </td>
                      <td>
                        <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
                        <p className="mt-1 text-[11px] soft">{formatTanggal(r.tanggalPengajuan)}</p>
                      </td>
                      <td>
                        <p className="font-medium">{r.nama}</p>
                        <p className="text-[11px] soft">@{r.ownerUsername}</p>
                      </td>
                      <td className="text-[0.8rem]">{r.divisi}</td>
                      <td>
                        <span className={`chip ${r.kategori === "Reimburse" ? "chip-blue" : "chip-violet"}`}>
                          {r.kategori}
                        </span>
                      </td>
                      <td>
                        <HiddenMoney value={r.nominal} />
                      </td>
                      <td>
                        {r.pdfFileId ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPdfTarget(r);
                              setPictMsg(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-semibold tx-gold transition-colors"
                            style={{ borderColor: "var(--line)", background: "rgba(246,181,30,0.07)" }}
                          >
                            PDF {r.no}
                          </button>
                        ) : (
                          <span className="text-[11px] soft">PDF belum ada</span>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          {menuKey === "approval" ? (
                            <>
                              <ApproveFlipButton
                                onApprove={() => {
                                  openConfirm({ kind: "approve", ids: [r.id], bulk: false });
                                }}
                              />
                              <PressButton
                                size="sm"
                                variant="red"
                                onClick={() => openConfirm({ kind: "reject", ids: [r.id], bulk: false })}
                              >
                                ✕ Reject
                              </PressButton>
                            </>
                          ) : (
                            <PressButton
                              size="sm"
                              variant="gold"
                              onClick={() => openConfirm({ kind: "resubmit", ids: [r.id], bulk: false })}
                            >
                              ⟳ Cancel Reject
                            </PressButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        question={question}
        hint={
          confirm
            ? needsBukti
              ? `${confirm.ids.length} pengajuan dipilih. Approval Budgeting wajib menyertakan file Bukti Transfer (JPG/JPEG/PNG/PDF, maks. 4 MB).`
              : `${confirm.ids.length} pengajuan dipilih.`
            : undefined
        }
        confirmLabel={confirmLabel}
        tone={confirm?.kind === "approve" ? "approve" : confirm?.kind === "reject" ? "reject" : "resubmit"}
        busy={busy}
        confirmDisabled={Boolean(needsBukti && !approvalFile)}
        onConfirm={() => void applyConfirm()}
        onCancel={() => setConfirm(null)}
      >
        {needsBukti ? (
          <div>
            <label htmlFor="approval-bukti" className="mb-1.5 block text-[11px] font-semibold tx-gold">
              Bukti Transfer (wajib) — akan tampil di halaman ke-2 PDF dengan watermark PROOF REQUIRED
            </label>
            <input
              id="approval-bukti"
              type="file"
              accept="image/jpeg,image/jpg,image/png,application/pdf"
              className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
              onChange={onApprovalFile}
            />
            {approvalFile ? (
              <p className="mt-1.5 text-[11px] text-emerald-500">File dipilih: {approvalFile.name}</p>
            ) : null}
            {approvalFileErr ? <Toast message={approvalFileErr} tone="error" /> : null}
          </div>
        ) : null}
      </ConfirmDialog>

      <SideDrawer
        open={Boolean(pdfTarget)}
        onClose={() => setPdfTarget(null)}
        title={`PDF Receipt — ${pdfTarget?.no ?? ""}`}
        subtitle={
          pdfTarget
            ? `${pdfTarget.nama} · ${pdfTarget.divisi} · ${pdfTarget.kategori} · ${formatRupiah(pdfTarget.nominal)}`
            : undefined
        }
        maxWidth="max-w-5xl"
      >
        {pdfTarget?.pdfFileId ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/files/${pdfTarget.pdfFileId}?download=1`}
                download={`${pdfTarget.no.replace(/\//g, "-")}.pdf`}
                className="btn3d blue sm"
              >
                ⬇ Save As PDF
              </a>
              <PressButton
                size="sm"
                variant="violet"
                onClick={async () => {
                  const err = await savePdfAsPict(pdfTarget.pdfFileId!, pdfTarget.no);
                  setPictMsg(err ? `Gagal: ${err}` : "Gambar PNG tersimpan.");
                }}
              >
                🖼 Save As Pict.
              </PressButton>
              <a
                href={`/api/files/${pdfTarget.pdfFileId}`}
                target="_blank"
                rel="noreferrer"
                className="btn3d ghost sm"
              >
                ↗ Buka tab baru
              </a>
            </div>
            {pictMsg ? <Toast message={pictMsg} tone={pictMsg.startsWith("Gagal") ? "error" : "ok"} /> : null}
            <PdfCanvasPreview key={`${pdfTarget.id}-${pdfTarget.pdfFileId}`} fileId={pdfTarget.pdfFileId} title={pdfTarget.no} />
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
