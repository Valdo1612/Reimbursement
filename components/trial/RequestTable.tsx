"use client";

import type { ReactNode } from "react";
import {
  formatRupiah,
  statusLabel,
  statusTone,
  type Tone,
  type TrialRequest,
} from "@/lib/demo";

const toneClasses: Record<Tone, string> = {
  amber: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
  green: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
  red: "bg-red-400/10 text-red-300 ring-red-400/25",
  blue: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  gold: "bg-gold/10 text-gold-soft ring-gold/25",
};

const dotClasses: Record<Tone, string> = {
  amber: "bg-amber-400",
  green: "bg-emerald-400",
  red: "bg-red-400",
  blue: "bg-sky-400",
  gold: "bg-gold",
};

export function StatusBadge({ request }: { request: TrialRequest }) {
  const tone = statusTone(request);
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] ring-1 ${toneClasses[tone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClasses[tone]}`} />
      {statusLabel(request)}
    </span>
  );
}

export function CategoryBadge({ kategori }: { kategori: TrialRequest["kategori"] }) {
  const cls =
    kategori === "Reimburse"
      ? "bg-sky-400/10 text-sky-300 ring-sky-400/25"
      : "bg-violet-400/10 text-violet-300 ring-violet-400/25";
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap ring-1 ${cls}`}>
      {kategori}
    </span>
  );
}

export function RequestTable({
  rows,
  renderActions,
  emptyText = "Belum ada data pada menu ini.",
}: {
  rows: TrialRequest[];
  renderActions?: (row: TrialRequest) => ReactNode;
  emptyText?: string;
}) {
  return (
    <div className="glass-strong overflow-hidden rounded-3xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-gold/10 text-[11px] tracking-wider text-white/40 uppercase">
              <th className="px-5 py-3 font-medium">Nomor Pengajuan</th>
              <th className="px-5 py-3 font-medium">Nama / Divisi</th>
              <th className="px-5 py-3 font-medium">Kategori</th>
              <th className="px-5 py-3 font-medium">Keperluan</th>
              <th className="px-5 py-3 font-medium">Total Nominal</th>
              <th className="px-5 py-3 font-medium">Status</th>
              {renderActions ? <th className="px-5 py-3 font-medium">Aksi</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={renderActions ? 7 : 6}
                  className="px-5 py-10 text-center text-sm text-white/45"
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]"
                >
                  <td className="px-5 py-3.5 align-top">
                    <p className="font-mono text-xs text-gold-soft">{row.no}</p>
                    <p className="mt-1 text-[11px] text-white/35">{row.tanggal}</p>
                    {row.bukti ? (
                      <p className="mt-1 text-[11px] break-all text-emerald-300/80">
                        Bukti: {row.bukti}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-5 py-3.5 align-top">
                    <p className="font-medium text-white/90">{row.nama}</p>
                    <p className="text-[11px] text-white/45">{row.divisi}</p>
                  </td>
                  <td className="px-5 py-3.5 align-top">
                    <CategoryBadge kategori={row.kategori} />
                  </td>
                  <td className="px-5 py-3.5 align-top text-white/65">{row.keperluan}</td>
                  <td className="px-5 py-3.5 align-top font-semibold whitespace-nowrap text-white/90">
                    {formatRupiah(row.nominal)}
                  </td>
                  <td className="px-5 py-3.5 align-top">
                    <StatusBadge request={row} />
                  </td>
                  {renderActions ? (
                    <td className="px-5 py-3.5 align-top">{renderActions(row)}</td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
