"use client";

import { useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import Link from "next/link";
import {
  canEditRequest,
  menusByRole,
  roleLabel,
  type Kategori,
  type Role,
  type TrialRequest,
  type TrialUser,
} from "@/lib/demo";
import { RequestTable } from "./RequestTable";
import SuperAdmin from "./SuperAdmin";
import ApprovalPanel from "./ApprovalPanel";
import RequestForm, { type NewRequestDraft } from "./RequestForm";

export type DashboardProps = {
  user: TrialUser;
  users: TrialUser[];
  requests: TrialRequest[];
  divisions: string[];
  onLogout: () => void;
  onUpdateUser: (id: string, patch: Partial<TrialUser>) => void;
  onUpdateRequest: (id: string, patch: Partial<TrialRequest>) => void;
  onAddRequest: (draft: NewRequestDraft) => void;
  onAddDivision: (name: string) => string | null;
  onRemoveDivision: (name: string) => void;
};

const pill =
  "rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap";

function mineOf(user: TrialUser, requests: TrialRequest[]): TrialRequest[] {
  return requests.filter(
    (r) => r.ownerUsername.toLowerCase() === user.username.toLowerCase(),
  );
}

function rowsForMenu(
  menuKey: string,
  role: Role,
  user: TrialUser,
  requests: TrialRequest[],
): TrialRequest[] {
  const mine = mineOf(user, requests);

  if (role === "pekerja") {
    if (menuKey === "pengajuan") {
      return mine.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance");
    }
    if (menuKey === "diterima") return mine.filter((r) => r.status === "approved_finance");
    if (menuKey === "selesai") return mine.filter((r) => r.status === "done");
    if (menuKey === "ditolak") return mine.filter((r) => r.status === "rejected");
    return [];
  }

  if (role === "hrd") {
    if (menuKey === "pengajuan") {
      return requests.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance");
    }
    if (menuKey === "approval") return requests.filter((r) => r.status === "pending_hrd");
    if (menuKey === "reject") {
      return requests.filter((r) => r.status === "rejected" && r.rejectedBy === "HRD");
    }
    if (menuKey === "upload") return requests.filter((r) => r.status === "approved_finance");
    if (menuKey === "selesai") return requests.filter((r) => r.status === "done");
    return [];
  }

  if (role === "finance") {
    if (menuKey === "pengajuan") {
      return requests.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance");
    }
    if (menuKey === "approval") return requests.filter((r) => r.status === "pending_finance");
    if (menuKey === "reject") {
      return requests.filter((r) => r.status === "rejected" && r.rejectedBy === "Finance");
    }
    if (menuKey === "upload") return requests.filter((r) => r.status === "approved_finance");
    if (menuKey === "selesai") return requests.filter((r) => r.status === "done");
    return [];
  }

  // superadmin
  if (menuKey === "pending") {
    return requests.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance");
  }
  return requests;
}

function menuCount(
  menuKey: string,
  role: Role,
  user: TrialUser,
  requests: TrialRequest[],
  users: TrialUser[],
): number | undefined {
  if (role === "superadmin") {
    if (menuKey === "account") return users.length;
    if (menuKey === "request") return requests.length;
    if (menuKey === "pending") return rowsForMenu(menuKey, role, user, requests).length;
    return undefined;
  }
  return rowsForMenu(menuKey, role, user, requests).length;
}

function statsFor(
  role: Role,
  user: TrialUser,
  requests: TrialRequest[],
): { label: string; value: number; hint?: string }[] {
  const mine = mineOf(user, requests);

  if (role === "pekerja") {
    const rejected = mine.filter((r) => r.status === "rejected").length;
    return [
      { label: "Total Pengajuan", value: mine.length },
      {
        label: "Pengajuan",
        value: mine.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance")
          .length,
        hint: "Menunggu approval",
      },
      {
        label: "Pengajuan Selesai",
        value: mine.filter((r) => r.status === "done").length,
        hint: "Bukti transfer terunggah",
      },
      {
        label: "Pengajuan di Tolak",
        value: rejected,
        hint: rejected === 0 ? "Belum ada penolakan" : "Ditolak HRD / Finance",
      },
    ];
  }

  if (role === "hrd") {
    return [
      {
        label: "Perlu Approval",
        value: requests.filter((r) => r.status === "pending_hrd").length,
        hint: "Reimburse & Budgeting",
      },
      {
        label: "Menunggu Finance",
        value: requests.filter((r) => r.status === "pending_finance").length,
        hint: "Sudah disetujui HRD",
      },
      {
        label: "Siap Dibayar",
        value: requests.filter((r) => r.status === "approved_finance").length,
        hint: "Perlu upload bukti transfer",
      },
      {
        label: "Sudah Ditolak",
        value: requests.filter((r) => r.status === "rejected" && r.rejectedBy === "HRD").length,
        hint: "Ditolak HRD",
      },
    ];
  }

  return [
    {
      label: "Perlu Approval",
      value: requests.filter((r) => r.status === "pending_finance").length,
      hint: "Sudah disetujui HRD",
    },
    {
      label: "Siap Dibayar",
      value: requests.filter((r) => r.status === "approved_finance").length,
      hint: "Menunggu bukti transfer",
    },
    {
      label: "Selesai",
      value: requests.filter((r) => r.status === "done").length,
      hint: "Bukti transfer terunggah",
    },
    {
      label: "Ditolak",
      value: requests.filter((r) => r.status === "rejected" && r.rejectedBy === "Finance").length,
      hint: "Ditolak Finance",
    },
  ];
}

function StatCards({
  stats,
}: {
  stats: { label: string; value: number; hint?: string }[];
}) {
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((s, i) => (
        <div key={s.label} className="glass card-hover group relative overflow-hidden rounded-2xl p-5">
          <div
            aria-hidden="true"
            className="absolute -top-12 -right-10 h-28 w-28 rounded-full bg-gold/15 opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100"
          />
          <div className="relative flex items-start justify-between gap-3">
            <p className="max-w-[75%] text-xs leading-snug font-medium text-white/60">{s.label}</p>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold ring-1 ring-gold/20">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                {i % 2 === 0 ? (
                  <path d="M7 3h7l4 4v14H7z M14 3v5h5" strokeLinejoin="round" />
                ) : (
                  <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </span>
          </div>
          <p className="relative mt-4 font-display text-4xl font-bold text-gold-soft">{s.value}</p>
          {s.hint ? <p className="relative mt-1.5 text-[11px] text-white/45">{s.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

function UploadBuktiButton({
  requestId,
  onUpdateRequest,
}: {
  requestId: string;
  onUpdateRequest: (id: string, patch: Partial<TrialRequest>) => void;
}) {
  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      window.alert("Bukti transfer harus berupa file PDF.");
      e.target.value = "";
      return;
    }
    // Mode trial: hanya nama file yang dicatat di memori, tidak ada file yang diunggah.
    onUpdateRequest(requestId, { status: "done", bukti: file.name });
  }

  return (
    <label
      className={`${pill} cursor-pointer bg-gold/15 text-gold-soft ring-1 ring-gold/30 hover:bg-gold/25`}
    >
      Upload PDF
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={handleChange}
      />
    </label>
  );
}

export default function Dashboard({
  user,
  users,
  requests,
  divisions,
  onLogout,
  onUpdateUser,
  onUpdateRequest,
  onAddRequest,
  onAddDivision,
  onRemoveDivision,
}: DashboardProps) {
  const role = user.role;
  const roleMenus = menusByRole[role];
  const visibleMenus = roleMenus.filter((m) => user.access[m.key] !== false);
  const [activeMenu, setActiveMenu] = useState<string>(
    () => visibleMenus[0]?.key ?? roleMenus[0]?.key ?? "home",
  );
  const [formKategori, setFormKategori] = useState<Kategori | null>(null);
  const [editing, setEditing] = useState<TrialRequest | null>(null);

  const activeDef = visibleMenus.find((m) => m.key === activeMenu) ?? visibleMenus[0] ?? null;
  const activeKey = activeDef?.key ?? "";
  const isSuper = role === "superadmin";
  const stats = isSuper ? [] : statsFor(role, user, requests);
  const rows = !isSuper && activeKey ? rowsForMenu(activeKey, role, user, requests) : [];

  const initials =
    user.nama
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  const isApprovalPanel = (role === "hrd" || role === "finance") && (activeKey === "approval" || activeKey === "reject");
  const canCreate = activeKey === "pengajuan" && role !== "superadmin";

  function renderActions(r: TrialRequest): ReactNode {
    if (role === "pekerja" && canEditRequest(r)) {
      return (
        <button
          type="button"
          onClick={() => setEditing(r)}
          className={`${pill} bg-gold/15 text-gold-soft ring-1 ring-gold/30 hover:bg-gold/25`}
        >
          Edit Pengajuan
        </button>
      );
    }

    if (activeKey === "upload" && r.status === "approved_finance") {
      return <UploadBuktiButton requestId={r.id} onUpdateRequest={onUpdateRequest} />;
    }

    return <span className="text-[11px] text-white/30">—</span>;
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1400px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:gap-6 lg:py-6">
      {/* Sidebar */}
      <aside className="glass-strong flex shrink-0 flex-col rounded-3xl p-4 lg:w-64">
        <div className="flex items-center justify-between gap-3 lg:justify-start">
          <Link href="/" className="flex items-center gap-3" aria-label="Kembali ke beranda">
            <img
              src="/icon-asnet.png"
              alt="Logo ASNET"
              width={40}
              height={40}
              className="h-10 w-10 rounded-xl object-cover ring-1 ring-gold/30"
            />
            <span className="leading-tight">
              <span className="block font-display text-sm font-bold tracking-[0.18em] text-gold-soft">
                ASNET
              </span>
              <span className="block text-[10px] text-white/50">Reimburse and Budgeting</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-full border border-gold/25 px-3 py-1.5 text-[11px] text-gold-soft transition-colors hover:border-gold/60 lg:hidden"
          >
            Keluar
          </button>
        </div>

        <div className="mt-5 hidden items-center gap-3 rounded-2xl border border-gold/10 bg-white/[0.03] p-3 lg:flex">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold-soft to-gold-deep font-display text-xs font-bold text-ink">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Halo, {user.nama}</p>
            <p className="truncate text-[10px] text-white/45">{user.division}</p>
          </div>
        </div>

        {visibleMenus.length === 0 ? (
          <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/5 px-3 py-2.5 text-[11px] leading-relaxed text-red-300/80">
            Semua menu untuk akun ini sedang dinonaktifkan oleh Super Admin.
          </p>
        ) : (
          <nav
            className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:mt-6 lg:flex-col lg:overflow-visible lg:pb-0"
            aria-label="Menu utama"
          >
            {visibleMenus.map((m) => {
              const count = menuCount(m.key, role, user, requests, users);
              const active = m.key === activeKey;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setActiveMenu(m.key)}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                    active
                      ? "bg-gradient-to-r from-gold to-gold-deep font-semibold text-ink shadow-[0_10px_26px_-12px_rgba(246,181,30,0.8)]"
                      : "text-white/65 hover:bg-white/[0.04] hover:text-gold-soft"
                  }`}
                >
                  <span className="whitespace-nowrap">{m.label}</span>
                  {typeof count === "number" ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        active ? "bg-ink/15 text-ink" : "bg-white/[0.06] text-white/55"
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        )}

        <div className="mt-auto hidden pt-6 lg:block">
          <div className="rounded-2xl border border-gold/10 bg-white/[0.03] p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold-deep font-display text-[10px] font-bold text-ink">
                {initials}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-xs font-semibold text-white/85">
                  {user.nama}
                </span>
                <span className="block text-[10px] tracking-wider text-gold-soft/80 uppercase">
                  {roleLabel[role]}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="mt-3 w-full rounded-xl border border-gold/20 px-3 py-2 text-xs text-gold-soft transition-colors hover:border-gold/50 hover:bg-gold/10"
            >
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Konten */}
      <main className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.2em] text-white/40 uppercase">
              Dashboard {roleLabel[role]}
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {activeDef?.label ?? roleLabel[role]}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-gold/10 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-gold-soft uppercase ring-1 ring-gold/30">
              {roleLabel[role]}
            </span>
            <span className="rounded-full bg-orange-400/10 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-orange-300 uppercase ring-1 ring-orange-400/25">
              Mode Trial
            </span>
          </div>
        </div>

        <p className="glass mt-4 rounded-2xl px-4 py-2.5 text-[11px] leading-relaxed text-white/45">
          Mode trial: data hanya di memori browser. Tidak terhubung ke Clerk, Convex, Neon, atau
          penyimpanan file. Muat ulang halaman untuk mengembalikan data contoh.
        </p>

        {isSuper ? (
          activeDef ? (
            <SuperAdmin
              panel={activeKey}
              users={users}
              requests={requests}
              divisions={divisions}
              onUpdateUser={onUpdateUser}
              onUpdateRequest={onUpdateRequest}
              onAddDivision={onAddDivision}
              onRemoveDivision={onRemoveDivision}
            />
          ) : (
            <p className="glass-strong mt-5 rounded-2xl px-4 py-6 text-center text-sm text-white/50">
              Semua menu untuk akun ini sedang dinonaktifkan.
            </p>
          )
        ) : activeDef ? (
          isApprovalPanel ? (
            <ApprovalPanel
              role={role as "hrd" | "finance"}
              menuKey={activeKey as "approval" | "reject"}
              requests={requests}
              onUpdateRequest={onUpdateRequest}
            />
          ) : (
            <>
              <StatCards stats={stats} />

              {canCreate ? (
                <div className="glass mt-5 rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-semibold">
                        Buat Pengajuan Baru
                      </h2>
                      <p className="mt-0.5 text-[11px] text-white/45">
                        Pilih kategori. Form isian mengikuti Form Master Reimburse / Budgeting.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setFormKategori("Reimburse")}
                        className="rounded-2xl bg-gradient-to-r from-orange-400 to-orange-600 px-4 py-2.5 text-xs font-bold tracking-wide text-white uppercase shadow-[0_12px_30px_-14px_rgba(251,146,60,0.9)] transition-transform hover:-translate-y-0.5"
                      >
                        + Reimburse
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormKategori("Budgeting")}
                        className="rounded-2xl bg-gradient-to-r from-violet-500 to-violet-700 px-4 py-2.5 text-xs font-bold tracking-wide text-white uppercase shadow-[0_12px_30px_-14px_rgba(139,92,246,0.9)] transition-transform hover:-translate-y-0.5"
                      >
                        + Budgeting
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold">{activeDef.label}</h2>
                <span className="text-[11px] text-white/40">
                  {rows.length} data · data contoh mode trial
                </span>
              </div>
              <div className="mt-3">
                <RequestTable
                  rows={rows}
                  renderActions={renderActions}
                  emptyText={
                    role === "pekerja"
                      ? "Belum ada pengajuan pada kategori ini untuk akun Anda."
                      : "Belum ada data pada menu ini."
                  }
                />
              </div>
            </>
          )
        ) : null}
      </main>

      {formKategori ? (
        <RequestForm
          kategori={formKategori}
          user={user}
          onCancel={() => setFormKategori(null)}
          onSubmit={(draft) => {
            onAddRequest(draft);
            setFormKategori(null);
          }}
        />
      ) : null}

      {editing ? (
        <RequestForm
          kategori={editing.kategori}
          user={user}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(draft) => {
            onUpdateRequest(editing.id, {
              keperluan: draft.keperluan,
              nik: draft.nik,
              tanggalPengeluaran: draft.tanggalPengeluaran,
              items: draft.items,
              nominal: draft.items.reduce((sum, it) => sum + it.nominal, 0),
              ...(editing.status === "rejected"
                ? { status: "pending_hrd" as const, rejectedBy: undefined }
                : {}),
            });
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
