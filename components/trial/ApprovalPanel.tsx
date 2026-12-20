"use client";

import { useMemo, useState } from "react";
import {
  formatRupiah,
  nextStage,
  roleLabel,
  type Kategori,
  type TrialRequest,
} from "@/lib/demo";

type Stage = "hrd" | "finance";
type Confirm = {
  kind: "approve" | "reject" | "resubmit";
  ids: string[];
};

const pillBtn =
  "rounded-full px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors";

function stageStatus(role: Stage) {
  return role === "hrd" ? "pending_hrd" : "pending_finance";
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
        : "from-gold to-gold-deep";
  return (
    <div className="glass card-hover relative overflow-hidden rounded-2xl p-4">
      <span className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${bar}`} />
      <p className="text-[11px] font-medium text-white/60">{label}</p>
      <p className="mt-2 font-display text-3xl font-bold text-gold-soft">{value}</p>
      <p className="mt-1 text-[11px] leading-snug text-white/45">{hint}</p>
    </div>
  );
}

/**
 * Panel Approval & Reject untuk HRD / Finance (Flowchart 4).
 * - Approval: kartu hitung, filter kategori, centang per baris / seluruh list,
 *   konfirmasi "Yakin kah Anda untuk meng-approve ...?" sebelum status berubah.
 * - Reject: daftar pengajuan ditolak peran ini + Cancel Reject (Re-Submit).
 */
export default function ApprovalPanel({
  role,
  menuKey,
  requests,
  onUpdateRequest,
}: {
  role: Stage;
  menuKey: "approval" | "reject";
  requests: TrialRequest[];
  onUpdateRequest: (id: string, patch: Partial<TrialRequest>) => void;
}) {
  const [filter, setFilter] = useState<"all" | Kategori>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const stage = stageStatus(role);
  const rejectedBy: "HRD" | "Finance" = role === "hrd" ? "HRD" : "Finance";

  const baseRows = useMemo(() => {
    if (menuKey === "approval") return requests.filter((r) => r.status === stage);
    return requests.filter((r) => r.status === "rejected" && r.rejectedBy === rejectedBy);
  }, [menuKey, requests, stage, rejectedBy]);

  const rows = filter === "all" ? baseRows : baseRows.filter((r) => r.kategori === filter);
  const visibleIds = rows.map((r) => r.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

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

  function applyConfirm() {
    if (!confirm) return;
    const { kind, ids } = confirm;
    for (const id of ids) {
      if (kind === "approve") onUpdateRequest(id, { status: nextStage(role), rejectedBy: undefined });
      else if (kind === "reject")
        onUpdateRequest(id, { status: "rejected", rejectedBy });
      else onUpdateRequest(id, { status: stage, rejectedBy: undefined });
    }
    const n = ids.length;
    const who = roleLabel[role];
    setMessage(
      kind === "approve"
        ? `${n} pengajuan di-approve oleh ${who}. Status menjadi ${
            role === "hrd" ? "disetujui HRD — menunggu Finance" : "disetujui Finance — siap dibayar"
          }.`
        : kind === "reject"
          ? `${n} pengajuan di-reject oleh ${who}. Status menjadi "Pengajuan di Tolak".`
          : `${n} pengajuan di-re-submit. Status kembali menjadi PENDING (${who}).`,
    );
    setSelected(new Set());
    setConfirm(null);
  }

  const question =
    confirm?.kind === "approve"
      ? "Yakin kah Anda untuk meng-approve list ini ?"
      : confirm?.kind === "reject"
        ? "Yakin kah Anda untuk meng-reject list ini ?"
        : "Yakin kah Anda untuk meng-re-submit list ini ?";

  return (
    <div className="mt-5">
      {menuKey === "approval" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CounterCard
            label="Need Reimburse Approve"
            value={baseRows.filter((r) => r.kategori === "Reimburse").length}
            hint="Pengajuan Reimburse yang menunggu approve tahap ini"
          />
          <CounterCard
            label="Need Budgeting Approve"
            value={baseRows.filter((r) => r.kategori === "Budgeting").length}
            hint="Pengajuan Budgeting yang menunggu approve tahap ini"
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
                  (r.status === "approved_finance" || r.status === "done"),
              ).length
            }
            hint="Sudah di-approve HRD dan Finance"
            tone="green"
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <CounterCard
            label="Cancel Reimbursement"
            value={baseRows.filter((r) => r.kategori === "Reimburse").length}
            hint="Pengajuan Reimburse yang ditolak — bisa di-re-submit"
            tone="red"
          />
          <CounterCard
            label="Cancel Budgeting"
            value={baseRows.filter((r) => r.kategori === "Budgeting").length}
            hint="Pengajuan Budgeting yang ditolak — bisa di-re-submit"
            tone="red"
          />
        </div>
      )}

      {message ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2.5 text-xs text-emerald-200"
        >
          {message}
        </p>
      ) : null}

      <div className="glass-strong mt-4 overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-gold/10 px-4 py-3 sm:px-5">
          <span className="mr-1 text-[11px] font-semibold tracking-wider text-white/45 uppercase">
            Box Filter
          </span>
          {(["all", "Reimburse", "Budgeting"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                setSelected(new Set());
              }}
              aria-pressed={filter === f}
              className={`${pillBtn} ${
                filter === f
                  ? "bg-gradient-to-r from-gold to-gold-deep text-ink shadow-[0_10px_24px_-12px_rgba(246,181,30,0.8)]"
                  : "bg-white/[0.04] text-white/60 ring-1 ring-white/10 hover:text-gold-soft"
              }`}
            >
              {f === "all" ? "Semua" : f}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-white/40">{rows.length} data</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-gold/10 px-4 py-3 sm:px-5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/65">
            <input
              type="checkbox"
              checked={allChecked}
              onChange={toggleAll}
              className="h-4 w-4 accent-[#f6b51e]"
            />
            Check seluruh list
          </label>
          <span className="text-[11px] text-white/40">{selected.size} baris dipilih</span>
          {selected.size > 0 ? (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-[11px] text-white/40 underline-offset-2 transition-colors hover:text-red-300 hover:underline"
            >
              Kosongkan pilihan
            </button>
          ) : null}
          {selected.size > 0 ? (
            <div className="ml-auto flex flex-wrap gap-2">
              {menuKey === "approval" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirm({ kind: "approve", ids: [...selected] })}
                    className={`${pillBtn} bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-400/25`}
                  >
                    ✓ Approve {selected.size} list
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm({ kind: "reject", ids: [...selected] })}
                    className={`${pillBtn} bg-red-400/15 text-red-300 ring-1 ring-red-400/30 hover:bg-red-400/25`}
                  >
                    ✕ Reject {selected.size} list
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirm({ kind: "resubmit", ids: [...selected] })}
                  className={`${pillBtn} bg-gold/15 text-gold-soft ring-1 ring-gold/30 hover:bg-gold/25`}
                >
                  ⟳ Cancel Reject {selected.size} list
                </button>
              )}
            </div>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-gold/10 text-[11px] tracking-wider text-white/40 uppercase">
                <th className="w-10 px-4 py-3 font-medium">
                  <span className="sr-only">Pilih</span>
                </th>
                <th className="px-4 py-3 font-medium">Nomer Form</th>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Divisi</th>
                <th className="px-4 py-3 font-medium">Kategori</th>
                <th className="px-4 py-3 font-medium">Total Nominal</th>
                <th className="px-4 py-3 font-medium">PDF Receipt</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-white/45">
                    {menuKey === "approval"
                      ? "Tidak ada pengajuan yang menunggu approval Anda."
                      : "Tidak ada pengajuan yang ditolak pada tahap ini."}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const checked = selected.has(r.id);
                  const open = openId === r.id;
                  return (
                    <FragmentRow
                      key={r.id}
                      r={r}
                      checked={checked}
                      open={open}
                      onToggle={() => toggle(r.id)}
                      onOpen={() => setOpenId(open ? null : r.id)}
                      menuKey={menuKey}
                      onRowAction={(kind) => setConfirm({ kind, ids: [r.id] })}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
        >
          <div className="glass-strong w-full max-w-md rounded-3xl p-6 text-center shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)]">
            <p id="confirm-title" className="font-display text-xl leading-snug font-bold text-gold-soft">
              “{question}”
            </p>
            <p className="mt-2 text-xs text-white/50">{confirm.ids.length} pengajuan dipilih.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={applyConfirm}
                className={
                  confirm.kind === "reject"
                    ? "inline-flex items-center justify-center rounded-full bg-gradient-to-r from-red-400 to-red-600 px-4 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5"
                    : "btn-gold"
                }
              >
                {confirm.kind === "approve"
                  ? "Yes Accept"
                  : confirm.kind === "reject"
                    ? "Yes Reject"
                    : "Yes Re-Submit"}
              </button>
              <button type="button" onClick={() => setConfirm(null)} className="btn-ghost">
                No, I don&apos;t
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FragmentRow({
  r,
  checked,
  open,
  onToggle,
  onOpen,
  menuKey,
  onRowAction,
}: {
  r: TrialRequest;
  checked: boolean;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  menuKey: "approval" | "reject";
  onRowAction: (kind: "approve" | "reject" | "resubmit") => void;
}) {
  return (
    <>
      <tr
        className={`border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03] ${
          checked ? "bg-gold/[0.05]" : ""
        }`}
      >
        <td className="px-4 py-3.5 align-top">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`Pilih pengajuan ${r.no}`}
            className="mt-0.5 h-4 w-4 accent-[#f6b51e]"
          />
        </td>
        <td className="px-4 py-3.5 align-top">
          <p className="font-mono text-xs text-gold-soft">{r.no}</p>
          <p className="mt-1 text-[11px] text-white/35">{r.tanggal}</p>
        </td>
        <td className="px-4 py-3.5 align-top">
          <p className="font-medium text-white/90">{r.nama}</p>
          <button
            type="button"
            onClick={onOpen}
            className="mt-1 text-[11px] text-gold-soft/80 underline-offset-2 transition-colors hover:text-gold-soft hover:underline"
          >
            {open ? "Tutup detail" : "Lihat detail / PDF"}
          </button>
        </td>
        <td className="px-4 py-3.5 align-top text-white/65">{r.divisi}</td>
        <td className="px-4 py-3.5 align-top">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap ring-1 ${
              r.kategori === "Reimburse"
                ? "bg-sky-400/10 text-sky-300 ring-sky-400/25"
                : "bg-violet-400/10 text-violet-300 ring-violet-400/25"
            }`}
          >
            {r.kategori}
          </span>
        </td>
        <td className="px-4 py-3.5 align-top font-semibold whitespace-nowrap text-white/90">
          {formatRupiah(r.nominal)}
        </td>
        <td className="px-4 py-3.5 align-top">
          <a
            href={`#receipt-${r.id}`}
            onClick={(e) => {
              e.preventDefault();
              onOpen();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/20 bg-gold/[0.06] px-2.5 py-1.5 font-mono text-[10px] text-gold-soft transition-colors hover:border-gold/50"
          >
            PDF {r.no}
          </a>
        </td>
        <td className="px-4 py-3.5 align-top">
          <div className="flex flex-wrap gap-1.5">
            {menuKey === "approval" ? (
              <>
                <button
                  type="button"
                  onClick={() => onRowAction("approve")}
                  className={`${pillBtn} bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-400/25`}
                >
                  ✓ Approve
                </button>
                <button
                  type="button"
                  onClick={() => onRowAction("reject")}
                  className={`${pillBtn} bg-red-400/15 text-red-300 ring-1 ring-red-400/30 hover:bg-red-400/25`}
                >
                  ✕ Reject
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onRowAction("resubmit")}
                className={`${pillBtn} bg-gold/15 text-gold-soft ring-1 ring-gold/30 hover:bg-gold/25`}
              >
                ⟳ Cancel Reject
              </button>
            )}
          </div>
        </td>
      </tr>
      {open ? (
        <tr className="border-b border-white/[0.04] bg-white/[0.02]">
          <td colSpan={8} className="px-5 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-gold/10 bg-black/20 p-3 text-xs text-white/65">
                <p>
                  <span className="text-white/40">Keperluan:</span> {r.keperluan || "-"}
                </p>
                {r.tanggalPengeluaran ? (
                  <p className="mt-1">
                    <span className="text-white/40">Tanggal Pengeluaran:</span>{" "}
                    {r.tanggalPengeluaran}
                  </p>
                ) : null}
                {r.bukti ? (
                  <p className="mt-1">
                    <span className="text-white/40">Bukti Transfer:</span>{" "}
                    <span className="text-emerald-300">{r.bukti}</span>
                  </p>
                ) : null}
                {r.items?.length ? (
                  <table className="mt-3 w-full text-left text-[11px]">
                    <thead>
                      <tr className="text-white/40">
                        <th className="py-1 pr-2">Tanggal</th>
                        <th className="py-1 pr-2">Jenis</th>
                        <th className="py-1 pr-2">Deskripsi</th>
                        <th className="py-1 pr-2">Qty</th>
                        <th className="py-1 pr-2">Nominal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.items.map((it) => (
                        <tr key={it.id} className="border-t border-white/5">
                          <td className="py-1 pr-2 whitespace-nowrap">{it.tanggal}</td>
                          <td className="py-1 pr-2">{it.jenis}</td>
                          <td className="py-1 pr-2">{it.deskripsi}</td>
                          <td className="py-1 pr-2">{it.qty}</td>
                          <td className="py-1 pr-2 whitespace-nowrap">{formatRupiah(it.nominal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="mt-2 text-[11px] text-white/40">
                    Data contoh mode trial tidak menyertakan rincian baris.
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-gold/10 bg-black/20 p-3 text-xs leading-relaxed text-white/55">
                <p className="font-semibold text-gold-soft">PDF Receipt — {r.no}</p>
                <p className="mt-1">
                  Mode trial: file PDF asli baru dibuat dan disimpan setelah mode final terhubung
                  (Convex file storage). Di sini hanya pratinjau data pengajuan.
                </p>
                <p className="mt-2 text-[11px] text-white/40">
                  Aksi per baris memakai konfirmasi yang sama dengan aksi massal.
                </p>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
