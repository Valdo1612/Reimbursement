"use client";

import { useState } from "react";
import {
  FINANCE_DIVISION,
  HRD_DIVISION,
  menusByRole,
  nextStageSuperAdmin,
  roleLabel,
  roles,
  type Role,
  type TrialRequest,
  type TrialUser,
} from "@/lib/demo";
import { RequestTable } from "./RequestTable";

export type SuperAdminProps = {
  panel: string;
  users: TrialUser[];
  requests: TrialRequest[];
  divisions: string[];
  onUpdateUser: (id: string, patch: Partial<TrialUser>) => void;
  onUpdateRequest: (id: string, patch: Partial<TrialRequest>) => void;
  onAddDivision: (name: string) => string | null;
  onRemoveDivision: (name: string) => void;
};

const roleBadge: Record<Role, string> = {
  superadmin: "bg-gold/10 text-gold-soft ring-gold/30",
  finance: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  hrd: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
  pekerja: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
};

function initials(nama: string): string {
  return (
    nama
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U"
  );
}

export default function SuperAdmin(props: SuperAdminProps) {
  if (props.panel === "home") return <HomePanel requests={props.requests} />;
  if (props.panel === "account") return <AccountPanel {...props} />;
  if (props.panel === "pending") {
    return <PendingPanel requests={props.requests} onUpdateRequest={props.onUpdateRequest} />;
  }
  return (
    <div className="mt-5">
      <h2 className="font-display text-base font-semibold">Request List</h2>
      <p className="mt-1 text-[11px] text-white/40">
        Seluruh pengajuan Reimburse &amp; Budgeting dari semua pekerja.
      </p>
      <div className="mt-3">
        <RequestTable rows={props.requests} emptyText="Belum ada pengajuan." />
      </div>
    </div>
  );
}

/** Pending List: Super Admin boleh langsung Approve / Reject per baris atau massal. */
function PendingPanel({
  requests,
  onUpdateRequest,
}: {
  requests: TrialRequest[];
  onUpdateRequest: (id: string, patch: Partial<TrialRequest>) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{ kind: "approve" | "reject"; ids: string[] } | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);

  const rows = requests.filter(
    (r) => r.status === "pending_hrd" || r.status === "pending_finance",
  );
  const visibleIds = rows.map((r) => r.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  const pillBtn =
    "rounded-full px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors";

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
    let approvedToFinance = 0;
    let approvedFinal = 0;
    for (const id of ids) {
      const r = requests.find((x) => x.id === id);
      if (!r) continue;
      if (kind === "approve") {
        const next = nextStageSuperAdmin(r);
        if (next === "pending_finance") approvedToFinance += 1;
        else approvedFinal += 1;
        onUpdateRequest(id, { status: next, rejectedBy: undefined });
      } else {
        onUpdateRequest(id, { status: "rejected", rejectedBy: "Super Admin" });
      }
    }
    setMessage(
      kind === "approve"
        ? `Super Admin approve ${ids.length} pengajuan: ${approvedToFinance} lanjut ke Approval Finance, ${approvedFinal} siap dibayar.`
        : `Super Admin reject ${ids.length} pengajuan. Status menjadi "Ditolak Super Admin" dan Cancel Reject tersedia di menu HRD/Finance.`,
    );
    setSelected(new Set());
    setConfirm(null);
  }

  return (
    <div className="mt-5">
      <h2 className="font-display text-base font-semibold">Pending List</h2>
      <p className="mt-1 text-[11px] text-white/40">
        Pengajuan yang belum selesai di-approve HRD atau Finance. Super Admin dapat langsung
        Approve atau Reject dari sini.
      </p>

      {message ? (
        <p
          role="status"
          className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2.5 text-xs text-emerald-200"
        >
          {message}
        </p>
      ) : null}

      <div className="glass-strong mt-3 overflow-hidden rounded-3xl">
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
          <span className="text-[11px] text-white/40">
            {selected.size} baris dipilih · {rows.length} data
          </span>
          {selected.size > 0 ? (
            <div className="ml-auto flex flex-wrap gap-2">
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
                <th className="px-4 py-3 font-medium">Nomor Pengajuan</th>
                <th className="px-4 py-3 font-medium">Nama / Divisi</th>
                <th className="px-4 py-3 font-medium">Kategori</th>
                <th className="px-4 py-3 font-medium">Keperluan</th>
                <th className="px-4 py-3 font-medium">Total Nominal</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-white/45">
                    Tidak ada pengajuan pending.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const checked = selected.has(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={`border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03] ${
                        checked ? "bg-gold/[0.05]" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(r.id)}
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
                        <p className="text-[11px] text-white/45">{r.divisi}</p>
                      </td>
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
                      <td className="px-4 py-3.5 align-top text-white/65">{r.keperluan}</td>
                      <td className="px-4 py-3.5 align-top font-semibold whitespace-nowrap text-white/90">
                        {"Rp " + Math.round(r.nominal).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}
                      </td>
                      <td className="px-4 py-3.5 align-top text-[11px] text-white/60">
                        {r.status === "pending_hrd"
                          ? "Menunggu Approval HRD"
                          : "Disetujui HRD — menunggu Approval Finance"}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirm({ kind: "approve", ids: [r.id] })}
                            className={`${pillBtn} bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-400/25`}
                          >
                            ✓ Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirm({ kind: "reject", ids: [r.id] })}
                            className={`${pillBtn} bg-red-400/15 text-red-300 ring-1 ring-red-400/30 hover:bg-red-400/25`}
                          >
                            ✕ Reject
                          </button>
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

      {confirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-confirm-title"
        >
          <div className="glass-strong w-full max-w-md rounded-3xl p-6 text-center shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)]">
            <p id="sa-confirm-title" className="font-display text-xl leading-snug font-bold text-gold-soft">
              {confirm.kind === "approve"
                ? "“Yakin kah Anda untuk meng-approve list ini ?”"
                : "“Yakin kah Anda untuk meng-reject list ini ?”"}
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
                {confirm.kind === "approve" ? "Yes Accept" : "Yes Reject"}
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

function HomePanel({ requests }: { requests: TrialRequest[] }) {
  const pending = (r: TrialRequest) => r.status === "pending_hrd" || r.status === "pending_finance";
  const reimburse = requests.filter((r) => r.kategori === "Reimburse");
  const budgeting = requests.filter((r) => r.kategori === "Budgeting");

  const cards = [
    {
      label: "Reimburse Request List",
      value: reimburse.length,
      hint: "Seluruh pengajuan reimburse",
    },
    {
      label: "Budgeting Request List",
      value: budgeting.length,
      hint: "Seluruh pengajuan budgeting",
    },
    {
      label: "Reimburse Pending List",
      value: reimburse.filter(pending).length,
      hint: "Belum di-approve HRD/Finance",
    },
    {
      label: "Budgeting Pending List",
      value: budgeting.filter(pending).length,
      hint: "Belum di-approve HRD/Finance",
    },
    {
      label: "Reimburse Approval List",
      value: reimburse.filter((r) => r.status === "approved_finance").length,
      hint: "Disetujui HRD & Finance — siap dibayar",
    },
    {
      label: "Budgeting Approval List",
      value: budgeting.filter((r) => r.status === "approved_finance").length,
      hint: "Disetujui HRD & Finance — siap dibayar",
    },
    {
      label: "Reimburse Finished List",
      value: reimburse.filter((r) => r.status === "done").length,
      hint: "Bukti transfer sudah diunggah",
    },
    {
      label: "Budgeting Finished List",
      value: budgeting.filter((r) => r.status === "done").length,
      hint: "Bukti transfer sudah diunggah",
    },
  ];

  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((s) => (
          <div key={s.label} className="glass card-hover group relative overflow-hidden rounded-2xl p-5">
            <div
              aria-hidden="true"
              className="absolute -top-12 -right-10 h-28 w-28 rounded-full bg-gold/15 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
            />
            <div className="relative flex items-start justify-between gap-3">
              <p className="max-w-[75%] text-xs leading-snug font-medium text-white/60">{s.label}</p>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold ring-1 ring-gold/20">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M7 3h7l4 4v14H7z M14 3v5h5" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
            <p className="relative mt-4 font-display text-4xl font-bold text-gold-soft">{s.value}</p>
            {s.hint ? <p className="relative mt-1.5 text-[11px] text-white/45">{s.hint}</p> : null}
          </div>
        ))}
      </div>
      <p className="mt-5 rounded-2xl border border-gold/15 bg-gold/[0.05] px-4 py-3 text-center text-xs text-gold-soft/85">
        Total Reimburse + Budgeting = Pending + Approval + Finished. Angka diperbarui langsung saat
        status pengajuan berubah.
      </p>
    </>
  );
}

function AccountPanel({
  users,
  divisions,
  onUpdateUser,
  onAddDivision,
  onRemoveDivision,
}: SuperAdminProps) {
  const [query, setQuery] = useState("");
  const [accessId, setAccessId] = useState<string | null>(null);
  const [newDivision, setNewDivision] = useState("");
  const [divisionMsg, setDivisionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const accessUser = users.find((u) => u.id === accessId) ?? null;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? users.filter((u) =>
        [u.nama, u.username, u.email, u.division].some((v) => v.toLowerCase().includes(q)),
      )
    : users;
  const pendingAccess = users.filter((u) => u.accessRequest);

  function handleAddDivision() {
    const name = newDivision.trim();
    if (!name) {
      setDivisionMsg({ ok: false, text: "Nama divisi tidak boleh kosong." });
      return;
    }
    const err = onAddDivision(name);
    if (err) {
      setDivisionMsg({ ok: false, text: err });
      return;
    }
    setNewDivision("");
    setDivisionMsg({
      ok: true,
      text: `Divisi "${name}" ditambahkan dan langsung muncul di pilihan Sign Up.`,
    });
  }

  return (
    <>
      {pendingAccess.length > 0 ? (
        <div className="mt-5 rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 sm:p-5">
          <h3 className="font-display text-sm font-semibold text-gold-soft">
            Permintaan Akses ({pendingAccess.length})
          </h3>
          <p className="mt-1 text-[11px] text-white/50">
            Cukup klik satu tombol untuk memberi atau menolak akses.
          </p>
          <ul className="mt-3 space-y-2">
            {pendingAccess.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/10 bg-black/20 px-3 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-white/90">
                    {u.nama} <span className="text-white/40">@{u.username}</span>
                  </span>
                  <span className="block truncate text-[11px] text-gold-soft/80">
                    {u.accessRequest}
                  </span>
                </span>
                <span className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateUser(u.id, { role: "finance", access: {}, accessRequest: undefined })
                    }
                    className="rounded-full bg-gradient-to-r from-gold to-gold-deep px-3 py-1.5 text-[11px] font-semibold text-ink"
                  >
                    Setujui → Menu Finance
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateUser(u.id, { accessRequest: undefined })}
                    className="rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/60 transition-colors hover:text-white"
                  >
                    Tolak
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="glass mt-5 rounded-2xl p-4 sm:p-5">
        <h3 className="font-display text-sm font-semibold">Kelola Divisi / Departement</h3>
        <p className="mt-0.5 text-[11px] text-white/45">
          Tambah atau hapus pilihan divisi yang muncul di form Sign Up. Dua divisi inti (HRD dan
          Finance) tidak dapat dihapus.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {divisions.map((d) => {
            const locked = d === HRD_DIVISION || d === FINANCE_DIVISION;
            return (
              <span
                key={d}
                className="inline-flex items-center gap-2 rounded-full border border-gold/15 bg-white/[0.04] px-3 py-1.5 text-xs text-white/80"
              >
                {d}
                {locked ? (
                  <span className="text-[10px] text-gold-soft/70">inti</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Hapus divisi ${d}`}
                    onClick={() => onRemoveDivision(d)}
                    className="rounded-full px-1 text-white/40 transition-colors hover:text-red-300"
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={newDivision}
            onChange={(e) => setNewDivision(e.target.value)}
            placeholder="Nama divisi baru, mis. Legal"
            aria-label="Nama divisi baru"
            className="field max-w-xs flex-1 py-2 text-sm"
          />
          <button type="button" onClick={handleAddDivision} className="btn-gold px-4 py-2 text-sm">
            Tambah Divisi
          </button>
        </div>
        {divisionMsg ? (
          <p className={`mt-2 text-xs ${divisionMsg.ok ? "text-emerald-300" : "text-red-300"}`}>
            {divisionMsg.text}
          </p>
        ) : null}
      </div>

      <div className="glass-strong mt-5 overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/10 px-5 py-4">
          <h3 className="font-display text-base font-semibold">Account</h3>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, username, email, divisi…"
            aria-label="Cari akun"
            className="field w-full py-2 text-sm sm:w-72"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-gold/10 text-[11px] tracking-wider text-white/40 uppercase">
                <th className="px-5 py-3 font-medium">Nama</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Divisi/Department</th>
                <th className="px-5 py-3 font-medium">Peran</th>
                <th className="px-5 py-3 font-medium">Menu Aktif</th>
                <th className="px-5 py-3 font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-white/45">
                    Tidak ada akun yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const activeMenus = menusByRole[u.role].filter((m) => u.access[m.key] !== false);
                  return (
                    <tr
                      key={u.id}
                      className="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold-deep font-display text-[10px] font-bold text-ink">
                            {initials(u.nama)}
                          </span>
                          <span>
                            <span className="block font-medium text-white/90">{u.nama}</span>
                            <span className="block text-[11px] text-white/40">@{u.username}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-white/60">{u.email}</td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] text-white/70">
                          {u.division}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${roleBadge[u.role]}`}
                        >
                          {roleLabel[u.role]}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[11px] leading-relaxed text-white/55">
                        {activeMenus.length} menu
                        {activeMenus.length > 0
                          ? " · " + activeMenus.map((m) => m.label).join(", ")
                          : " · tidak ada menu aktif"}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => setAccessId(u.id)}
                          className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap text-gold-soft transition-colors hover:border-gold/60 hover:bg-gold/20"
                        >
                          Atur Akses
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t border-gold/10 px-5 py-3 text-[11px] text-white/40">
          Menampilkan {filtered.length} dari {users.length} akun terdaftar (mode trial).
        </p>
      </div>

      {accessUser ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-8 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="access-title"
        >
          <div className="glass-strong my-auto w-full max-w-lg rounded-3xl p-6 sm:p-7">
            <p className="text-[11px] tracking-[0.2em] text-white/40 uppercase">Atur Akses</p>
            <h3 id="access-title" className="mt-1 font-display text-2xl font-bold">
              {accessUser.nama}
            </h3>
            <p className="mt-1 text-xs text-white/50">
              @{accessUser.username} · {accessUser.email} · Divisi {accessUser.division}
            </p>

            <div className="mt-4 space-y-1.5 rounded-2xl border border-gold/10 bg-white/[0.03] p-3 text-[11px] text-white/55">
              <p>
                Tanda tangan:{" "}
                <span className={accessUser.signatureName ? "text-emerald-300" : "text-white/40"}>
                  {accessUser.signatureName ? "sudah diunggah" : "belum ada"}
                </span>
              </p>
              {accessUser.division === FINANCE_DIVISION ? (
                <p>
                  Jawaban Finance:{" "}
                  <span className="text-gold-soft">
                    {accessUser.financeSameAsHRD === true
                      ? "Ya (menu Finance)"
                      : accessUser.financeSameAsHRD === false
                        ? "Tidak (menu Pekerja)"
                        : "belum dijawab"}
                  </span>
                </p>
              ) : null}
            </div>

            <div className="mt-5">
              <label htmlFor="access-role" className="mb-2 block text-xs font-medium text-white/70">
                Peran / Tampilan Menu
              </label>
              <select
                id="access-role"
                value={accessUser.role}
                onChange={(e) =>
                  onUpdateUser(accessUser.id, { role: e.target.value as Role, access: {} })
                }
                className="field text-sm [&>option]:bg-ink-2 [&>option]:text-white"
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel[r]}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-white/40">
                Ganti peran akan mengatur ulang menu aktif ke bawaan peran tersebut.
              </p>
            </div>

            <div className="mt-4">
              <p className="text-xs font-medium text-white/70">
                Menu yang diizinkan (
                {menusByRole[accessUser.role].filter((m) => accessUser.access[m.key] !== false).length}
                /{menusByRole[accessUser.role].length})
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {menusByRole[accessUser.role].map((m) => {
                  const allowed = accessUser.access[m.key] !== false;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      aria-pressed={allowed}
                      onClick={() =>
                        onUpdateUser(accessUser.id, {
                          access: { ...accessUser.access, [m.key]: !allowed },
                        })
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors ${
                        allowed
                          ? "bg-gradient-to-r from-gold to-gold-deep text-ink ring-gold/40"
                          : "bg-white/[0.04] text-white/45 ring-white/10 hover:text-white/70"
                      }`}
                    >
                      {allowed ? "✓ " : "○ "}
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-white/40">
                Klik menu untuk mengaktifkan / menonaktifkan. Perubahan langsung dipakai akun
                tersebut saat login.
              </p>
            </div>

            {accessUser.accessRequest ? (
              <div className="mt-4 rounded-2xl border border-gold/25 bg-gold/[0.07] p-3">
                <p className="text-xs text-gold-soft">Permintaan: {accessUser.accessRequest}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateUser(accessUser.id, {
                        role: "finance",
                        access: {},
                        accessRequest: undefined,
                      })
                    }
                    className="btn-gold px-3.5 py-1.5 text-xs"
                  >
                    Setujui → Menu Finance
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateUser(accessUser.id, { accessRequest: undefined })}
                    className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-white/65 transition-colors hover:text-white"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setAccessId(null)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
