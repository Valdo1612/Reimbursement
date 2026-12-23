"use client";

import { useState } from "react";
import { formatRupiah } from "@/lib/format";
import type { AppRequest, AppUser } from "@/lib/types";

type SubCard = { label: string; count: number; hint?: string };
type HomeGroup = {
  key: string;
  title: string;
  tone: "gold" | "green" | "red" | "blue";
  subs: SubCard[];
};

const TONE_BAR: Record<HomeGroup["tone"], string> = {
  gold: "from-[#f6b51e] to-[#b97a0a]",
  green: "from-emerald-400/80 to-emerald-600/60",
  red: "from-red-400/80 to-red-600/60",
  blue: "from-sky-400/80 to-blue-600/60",
};

function sumNominal(rows: AppRequest[]): number {
  return rows.reduce((s, r) => s + r.nominal, 0);
}

function hrDHomeGroups(role: AppUser["role"], requests: AppRequest[]): HomeGroup[] {
  const inRole = (r: AppRequest) =>
    role === "hrd"
      ? r.status === "pending_hrd"
      : role === "finance"
        ? r.status === "pending_finance"
        : r.status === "pending_hrd" || r.status === "pending_finance";
  const rejectedByRole = (r: AppRequest) =>
    r.status === "rejected" &&
    (role === "hrd"
      ? r.rejectedBy === "HRD"
      : role === "finance"
        ? r.rejectedBy === "Finance"
        : r.rejectedBy === "HRD" || r.rejectedBy === "Finance");
  const reimb = requests.filter((r) => r.kategori === "Reimburse");
  const budget = requests.filter((r) => r.kategori === "Budgeting");

  const approvalReimb = reimb.filter(inRole);
  const approvalBudget = budget.filter(inRole);

  const rejectReimb = reimb.filter(rejectedByRole);
  const rejectBudget = budget.filter(rejectedByRole);

  const needReimbApprove = reimb.filter((r) => r.status === "pending_finance");
  const needBudgetApprove = budget.filter((r) => r.status === "pending_finance");
  const pendingProof = budget.filter((r) => r.status === "pending_proof");
  const waitingTransfer = reimb.filter((r) => r.status === "approved_finance");

  const transferSent = reimb.filter((r) => r.status === "done" && Boolean(r.buktiTransferFileId));
  const reimbDone = reimb.filter((r) => r.status === "done");
  const budgetDone = budget.filter((r) => r.status === "done");

  return [
    {
      key: "approval",
      title: "Approval",
      tone: "gold",
      subs: [
        { label: "Reimbursement Approve", count: approvalReimb.length, hint: formatRupiah(sumNominal(approvalReimb)) },
        { label: "Budgeting Approve", count: approvalBudget.length, hint: formatRupiah(sumNominal(approvalBudget)) },
      ],
    },
    {
      key: "reject",
      title: "Reject",
      tone: "red",
      subs: [
        { label: "Pengajuan Reimburse di Tolak", count: rejectReimb.length },
        { label: "Pengajuan Budgeting di Tolak", count: rejectBudget.length },
      ],
    },
    {
      key: "pending",
      title: "Pending",
      tone: "blue",
      subs: [
        { label: "Need reimburse Approve", count: needReimbApprove.length },
        { label: "Need Budgeting Approve", count: needBudgetApprove.length },
        { label: "Pending - Bukti Pengeluaran Budgeting", count: pendingProof.length },
        { label: "Menunggu Bukti Transfer", count: waitingTransfer.length },
      ],
    },
    {
      key: "finished",
      title: "Finished",
      tone: "green",
      subs: [
        { label: "Bukti Transfer Terkirim", count: transferSent.length },
        { label: "Reimburse Finished", count: reimbDone.length },
        { label: "Budgeting Finished", count: budgetDone.length },
      ],
    },
  ];
}

function workerHomeGroups(mine: AppRequest[]): HomeGroup[] {
  const reimb = mine.filter((r) => r.kategori === "Reimburse");
  const budget = mine.filter((r) => r.kategori === "Budgeting");

  const reimbApproved = reimb.filter((r) => ["approved_finance", "done"].includes(r.status));
  const budgetApproved = budget.filter((r) => ["pending_proof", "proof_uploaded", "done"].includes(r.status));

  return [
    {
      key: "total",
      title: "Total Pengajuan",
      tone: "gold",
      subs: [
        { label: "Total Reimbursement", count: reimb.length, hint: formatRupiah(sumNominal(reimb)) },
        { label: "Total Budgeting", count: budget.length, hint: formatRupiah(sumNominal(budget)) },
      ],
    },
    {
      key: "approved",
      title: "Pengajuan di Setujui",
      tone: "green",
      subs: [
        { label: "Reimbursement Approved", count: reimbApproved.length },
        { label: "Budgeting Approved", count: budgetApproved.length },
      ],
    },
    {
      key: "rejected",
      title: "Pengajuan di Tolak",
      tone: "red",
      subs: [
        { label: "Reimbursement Rejected", count: reimb.filter((r) => r.status === "rejected").length },
        { label: "Budgeting Rejected", count: budget.filter((r) => r.status === "rejected").length },
      ],
    },
    {
      key: "pending",
      title: "Pending",
      tone: "blue",
      subs: [
        {
          label: "Pending Reimbursement Approve",
          count: reimb.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance").length,
        },
        {
          label: "Pending Budgeting Approve",
          count: budget.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance").length,
        },
        {
          label: "Pending - Bukti Pengeluaran Budgeting",
          count: budget.filter((r) => r.status === "pending_proof" || r.status === "proof_uploaded").length,
        },
      ],
    },
    {
      key: "done",
      title: "Selesai",
      tone: "gold",
      subs: [
        { label: "Reimbursement Succeeded", count: reimb.filter((r) => r.status === "done").length },
        { label: "Budgeting Succeeded", count: budget.filter((r) => r.status === "done").length },
      ],
    },
  ];
}

/** Dashboard Home: kartu utama diklik -> muncul sub-card summary. */
export default function HomePanel({ user, requests }: { user: AppUser; requests: AppRequest[] }) {
  const isPrivileged = user.role === "hrd" || user.role === "finance" || user.role === "hrd_finance";
  const groups = isPrivileged ? hrDHomeGroups(user.role, requests) : workerHomeGroups(requests);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = groups.find((g) => g.key === openKey) ?? null;

  return (
    <div className="mt-5">
      <div
        className="grid gap-3 sm:grid-cols-2"
        style={{ gridTemplateColumns: `repeat(auto-fit, minmax(210px, 1fr))` }}
      >
        {groups.map((g) => {
          const active = openKey === g.key;
          const total = g.subs.reduce((s, x) => s + x.count, 0);
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setOpenKey(active ? null : g.key)}
              aria-expanded={active}
              className="panel card-hover relative overflow-hidden p-4 text-left"
              style={active ? { borderColor: "var(--gold)", boxShadow: "0 12px 30px -18px rgba(246,181,30,0.85)" } : undefined}
            >
              <span className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${TONE_BAR[g.tone]}`} />
              <p className="text-xs font-medium muted">{g.title}</p>
              <p className="mt-2 font-display text-3xl font-bold tx-gold">{total}</p>
              <p className="mt-1 text-[11px] soft">
                {active ? "Klik untuk menutup summary" : "Klik untuk melihat summary"}
              </p>
            </button>
          );
        })}
      </div>

      {open ? (
        <div className="panel-solid mt-4 p-4 sm:p-5">
          <h2 className="font-display text-base font-bold">
            {open.title} <span className="text-xs font-normal soft">({open.subs.length} summary)</span>
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {open.subs.map((s) => (
              <div key={s.label} className="panel p-4">
                <p className="text-[11px] font-medium muted">{s.label}</p>
                <p className="mt-2 font-display text-2xl font-bold tx-gold">{s.count}</p>
                {s.hint ? <p className="mt-1 text-[11px] soft">{s.hint}</p> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="panel-solid mt-4 p-4 text-[11px] leading-relaxed soft sm:p-5">
        Halo, <b className="tx-gold">{user.nama}</b> — klik salah satu card di atas untuk melihat summary.
        Gunakan menu di samping untuk membuka daftar pengajuan.
      </div>
    </div>
  );
}
