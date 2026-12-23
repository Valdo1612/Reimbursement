"use client";

import { formatAngkaRupiah, formatLocalDateId, formatLocalTimeId, formatTanggal, watermarkOf } from "@/lib/format";
import type { AppRequest, DecisionEntry, Kategori, PdfWatermark } from "@/lib/types";

export type PdfDocData = {
  kategori: Kategori;
  nomor: string;
  nama: string;
  divisi: string;
  keperluan: string;
  nik?: string | null;
  tanggalPengajuan: string;
  submittedAt?: string | null;
  tanggalPengeluaran?: string | null;
  items: {
    tanggal: string;
    jenis: string;
    deskripsi: string;
    qty: number;
    nominal: number;
    bukti: string;
  }[];
  total: number;
  history?: DecisionEntry[];
  watermark?: PdfWatermark;
  flyerName?: string | null;
  flyerPreviewUrl?: string | null;
};

function shortDate(iso: string): string {
  const [y, m, d] = (iso || "").slice(0, 10).split("-");
  if (!y || !m || !d) return iso || "-";
  return `${d}/${m}/${y.slice(2)}`;
}

/** Dokumen A4 landscape (HTML + CSS cetak) sesuai Form Master Reimburse / Budgeting. */
export default function PdfDoc({ data }: { data: PdfDocData }) {
  const judul =
    data.kategori === "Reimburse"
      ? "FORM PENGAJUAN REIMBURSEMENT KARYAWAN"
      : "FORM PENGAJUAN BUDGETING EVENT KARYAWAN";
  const statement =
    data.kategori === "Reimburse"
      ? "Dengan mengajukan reimbursement ini, saya menyatakan bahwa pengeluaran yang diajukan benar-benar digunakan untuk kepentingan pekerjaan/perusahaan dan bukti transaksi yang dilampirkan adalah benar."
      : "Dengan mengajukan budgeting ini, saya menyatakan bahwa budget yang diajukan benar-benar digunakan untuk kepentingan pekerjaan/perusahaan dan bukti transaksi yang dilampirkan adalah benar.";
  const history = data.history ?? [];
  const hrdEntries = history.filter((h) => h.actor === "HRD" || h.actor === "Super Admin");
  const finEntries = history.filter((h) => h.actor === "Finance");
  const rows = Array.from({ length: 10 }, (_, i) => data.items[i] ?? null);

  return (
    <div className="doc-print-sheet">
      {data.watermark ? (
        <div className={`doc-wm ${data.watermark}`}>
          {data.watermark === "rejected"
            ? "Rejected"
            : data.watermark === "resubmitted"
              ? "Re-Submitted"
              : data.watermark === "proof_required"
                ? "PROOF REQUIRED"
                : "PAID"}
        </div>
      ) : null}

      <div className="doc-hdr">
        <div className="doc-hdr-row1">
          <div className="doc-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-asnet.jpg" alt="ASNET" />
          </div>
          <div className="doc-hdr-title">PT. USAHA ADI SANGGORO (ASNET)</div>
        </div>
        <div className="doc-hdr-row2">
          <div className="doc-title">
            <h1>{judul}</h1>
            <h2>{data.nomor}</h2>
          </div>
        </div>
      </div>

      <table className="doc-info">
        <tbody>
          <tr>
            <td className="lbl" style={{ width: "15.5%" }}>Nama Karyawan</td>
            <td style={{ width: "34.5%" }}>{data.nama || "-"}</td>
            <td className="lbl" style={{ width: "11%" }}>NIK</td>
            <td style={{ width: "39%" }}>{data.nik?.trim() || "-"}</td>
          </tr>
          <tr>
            <td className="lbl">Divisi/Departement</td>
            <td>{data.divisi || "-"}</td>
            <td className="lbl">Tanggal Pengajuan</td>
            <td>{formatTanggal(data.tanggalPengajuan)}</td>
          </tr>
          <tr>
            <td className="lbl">Keperluan</td>
            <td>{data.keperluan || "-"}</td>
            <td className="lbl">Tanggal Pengeluaran</td>
            <td>{formatTanggal(data.tanggalPengeluaran)}</td>
          </tr>
        </tbody>
      </table>

      <table className="doc-items" style={{ marginTop: "1.6mm" }}>
        <colgroup>
          <col style={{ width: "5%" }} />
          <col style={{ width: "11.5%" }} />
          <col style={{ width: "14%" }} />
          <col style={{ width: "30%" }} />
          <col style={{ width: "7.5%" }} />
          <col style={{ width: "16%" }} />
          <col style={{ width: "16%" }} />
        </colgroup>
        <thead>
          <tr>
            <th>No</th>
            <th>Tanggal</th>
            <th>Jenis Pengeluaran</th>
            <th>Deskripsi</th>
            <th>Qty Bon</th>
            <th>Nominal</th>
            <th>Bukti</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((it, i) => (
            <tr key={i}>
              <td className="c">{it ? i + 1 : ""}</td>
              <td className="c">{it ? shortDate(it.tanggal) : ""}</td>
              <td>{it?.jenis ?? ""}</td>
              <td>{it?.deskripsi ?? ""}</td>
              <td className="c">{it ? it.qty : ""}</td>
              <td className="nom">
                {it ? (
                  <span className="doc-nominal">
                    <span>Rp</span>
                    <span>{formatAngkaRupiah(it.nominal)}</span>
                  </span>
                ) : (
                  ""
                )}
              </td>
              <td style={{ fontSize: "6.4pt", color: "#555" }}>{it?.bukti ?? ""}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} />
            <td colSpan={2} className="doc-total-lbl">
              TOTAL PENGAJUAN
            </td>
            <td className="doc-total-val">
              <span className="doc-nominal">
                <span>Rp</span>
                <span>{formatAngkaRupiah(data.total)}</span>
              </span>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="doc-note">{statement}</div>
      <div className="doc-pers">PERSETUJUAN</div>

      <div className="doc-appr-label">
        <div style={{ width: "34%" }}>Diajukan Karyawan</div>
        <div className="doc-appr-right-label">Mengetahui</div>
      </div>
      <div className="doc-appr">
        <div className="box" style={{ width: "34%" }}>
          <div style={{ fontWeight: 700, marginTop: "1.5mm" }}>{data.nama || "-"}</div>
          <div style={{ fontWeight: 700 }}>{data.divisi || "-"}</div>
          <div style={{ marginTop: "1.5mm" }}>
            {data.submittedAt
              ? formatLocalDateId(data.submittedAt)
              : formatLocalDateId(`${data.tanggalPengajuan}T00:00:00+07:00`)}
          </div>
          {data.submittedAt ? <div>{formatLocalTimeId(data.submittedAt)}</div> : null}
        </div>
        <div className="doc-appr-right">
          <div className="box">
            <div className="box-title">HRD&GA / Finance</div>
            {hrdEntries.map((e, i) => (
              <div key={i} style={{ marginBottom: "0.8mm" }}>
                {e.action === "approve" ? (
                  <div>Approved by {e.by}</div>
                ) : e.action === "reject" ? (
                  <div>Rejected by ({e.by})</div>
                ) : (
                  <div>Re-Submitted by ({e.by})</div>
                )}
                <div style={{ fontWeight: 700 }}>{formatLocalDateId(e.at)}</div>
                <div>{formatLocalTimeId(e.at)}</div>
              </div>
            ))}
          </div>
          <div className="box">
            <div className="box-title">Finance / HRD&GA</div>
            {finEntries.map((e, i) => (
              <div key={i} style={{ marginBottom: "0.8mm" }}>
                {e.action === "approve" ? (
                  <div>Approved by {e.by}</div>
                ) : e.action === "reject" ? (
                  <div>Rejected by ({e.by})</div>
                ) : (
                  <div>Re-Submitted by ({e.by})</div>
                )}
                <div style={{ fontWeight: 700 }}>{formatLocalDateId(e.at)}</div>
                <div>{formatLocalTimeId(e.at)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {data.flyerName ? (
        <div className="doc-print-sheet" style={{ marginTop: "4mm" }}>
          <div className="doc-pers" style={{ marginTop: 0 }}>
            HALAMAN 2 — FLYER EVENT: {data.flyerName}
          </div>
          <div style={{ marginTop: "3mm", textAlign: "center" }}>
            {data.flyerPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.flyerPreviewUrl}
                alt={`Flayer event ${data.flyerName}`}
                style={{ maxWidth: "100%", maxHeight: "165mm", margin: "0 auto", objectFit: "contain" }}
              />
            ) : (
              <p style={{ fontSize: "8pt", color: "#555" }}>
                File flayer: {data.flyerName} (ditampilkan di halaman 2 PDF final).
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function watermarkForRequest(
  r: Pick<AppRequest, "status" | "history" | "kategori" | "buktiTransferFileId">,
) {
  return watermarkOf(r);
}
