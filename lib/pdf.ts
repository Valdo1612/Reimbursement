import "server-only";
import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { LOGO_JPG_BASE64 } from "./pdf-assets";
import type { DecisionEntry, Kategori } from "./types";
import { formatNomor, formatRupiah, formatTanggal, formatWibDateTime } from "./format";

export type PdfItem = {
  tanggal: string;
  jenis: string;
  deskripsi: string;
  qty: number;
  nominal: number;
  bukti: string;
};

export type PdfInput = {
  nomor: string;
  kategori: Kategori;
  nama: string;
  divisi: string;
  keperluan: string;
  nik?: string | null;
  tanggalPengajuan: string;
  tanggalPengeluaran?: string | null;
  items: PdfItem[];
  total: number;
  history: DecisionEntry[];
  signatures: Record<string, Uint8Array>;
  watermark: "rejected" | "resubmitted" | null;
};

const PAGE_W = 841.89;
const PAGE_H = 595.28;
const M = 28.35; // 10 mm
const W = PAGE_W - M * 2;
const H = PAGE_H - M * 2;

const GREEN = rgb(0.055, 0.47, 0.15);
const GREEN_DARK = rgb(0.08, 0.36, 0.14);
const LIGHT_GREEN = rgb(0.886, 0.937, 0.867);
const BORDER = rgb(0.3, 0.32, 0.3);
const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.36, 0.36, 0.36);
const WHITE = rgb(1, 1, 1);

function clean(s: string): string {
  return (s || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");
}

function fit(font: PDFFont, text: string, size: number, maxWidth: number): string {
  const t = clean(text);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  let s = t;
  while (s.length > 1 && font.widthOfTextAtSize(s + "...", size) > maxWidth) s = s.slice(0, -1);
  return s + "...";
}

function wrap(font: PDFFont, text: string, size: number, maxWidth: number, maxLines = 2): string[] {
  const words = clean(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === 0) lines.push("");
  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    const used = words.join(" ").length;
    const shown = lines.join(" ").length;
    if (used > shown) lines[maxLines - 1] = fit(font, last + " ...", size, maxWidth);
  }
  return lines;
}

export async function generateRequestPdf(input: PdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(clean(input.nomor));
  pdf.setAuthor("ASNET");
  const page = pdf.addPage([PAGE_W, PAGE_H]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const logo = await pdf.embedJpg(new Uint8Array(Buffer.from(LOGO_JPG_BASE64, "base64")));
  const sigImages = new Map<string, PDFImage>();
  for (const [actorId, bytes] of Object.entries(input.signatures)) {
    try {
      if (bytes[0] === 0x89 && bytes[1] === 0x50) sigImages.set(actorId, await pdf.embedPng(bytes));
      else if (bytes[0] === 0xff && bytes[1] === 0xd8) sigImages.set(actorId, await pdf.embedJpg(bytes));
    } catch {
      // tanda tangan rusak: lewati
    }
  }

  const ty = (t: number) => PAGE_H - M - t;

  function rect(x: number, t: number, w: number, h: number, opts?: { fill?: ReturnType<typeof rgb>; border?: boolean }) {
    page.drawRectangle({
      x: M + x,
      y: ty(t + h),
      width: w,
      height: h,
      color: opts?.fill,
      borderColor: opts?.border ? BORDER : undefined,
      borderWidth: opts?.border ? 0.6 : 0,
    });
  }

  function text(
    s: string,
    x: number,
    t: number,
    opts: { size: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: "left" | "center" | "right"; width?: number; baseline?: boolean },
  ) {
    const f = opts.font ?? font;
    const size = opts.size;
    const txt = clean(s);
    let dx = x;
    const tw = f.widthOfTextAtSize(txt, size);
    if (opts.align === "center" && opts.width !== undefined) dx = x + (opts.width - tw) / 2;
    if (opts.align === "right" && opts.width !== undefined) dx = x + opts.width - tw;
    const y = opts.baseline ? ty(t) : ty(t) - size * 0.82;
    page.drawText(txt, { x: M + dx, y, size, font: f, color: opts.color ?? BLACK });
  }

  // ------------------------------------------------------------------ header
  const headerH = 50;
  rect(0, 0, W, headerH, { border: true });
  rect(0, 0, 118, headerH, { fill: rgb(0.02, 0.02, 0.02), border: true });
  const logoH = 40;
  const logoW = Math.min(106, (logo.width / logo.height) * logoH);
  page.drawImage(logo, {
    x: M + (118 - logoW) / 2,
    y: ty(headerH - (headerH - logoH) / 2) - logoH,
    width: logoW,
    height: logoH,
  });
  rect(118, 0, W - 118, headerH, { fill: GREEN });
  text("PT. USAHA ADI SANGGORO (ASNET)", 118, 25 + 5.2, {
    size: 15,
    font: bold,
    color: WHITE,
    align: "center",
    width: W - 118,
  });

  // ------------------------------------------------------------------- title
  const titleT = headerH;
  const titleH = 42;
  const titleText =
    input.kategori === "Reimburse"
      ? "FORM PENGAJUAN REIMBURSEMENT KARYAWAN"
      : "FORM PENGAJUAN BUDGETING EVENT KARYAWAN";
  text(titleText, 0, titleT + 13 + 4.2, { size: 13, font: bold, color: GREEN_DARK, align: "center", width: W });
  text(input.nomor, 0, titleT + 29 + 4, { size: 12, font: bold, color: BLACK, align: "center", width: W });

  // -------------------------------------------------------------- info grid
  const infoT = titleT + titleH;
  const rowH = 15;
  const half = W / 2;
  const leftLabel = 122;
  const rightLabel = 86;
  const leftRows: [string, string][] = [
    ["Nama Karyawan", input.nama],
    ["Divisi/Departement", input.divisi],
    ["Keperluan", input.keperluan],
  ];
  const rightRows: [string, string][] = [
    ["NIK", input.nik?.trim() || "-"],
    ["Tanggal Pengajuan", formatTanggal(input.tanggalPengajuan)],
    ["Tanggal Pengeluaran", formatTanggal(input.tanggalPengeluaran)],
  ];
  for (let i = 0; i < 3; i++) {
    const t = infoT + i * rowH;
    rect(0, t, leftLabel, rowH, { fill: LIGHT_GREEN, border: true });
    rect(leftLabel, t, half - 4 - leftLabel, rowH, { border: true });
    text(leftRows[i][0], 4, t + rowH / 2 - 2.8, { size: 8, font: bold, color: GRAY });
    text(fit(font, leftRows[i][1], 8.5, half - 4 - leftLabel - 8), leftLabel + 4, t + rowH / 2 - 3, { size: 8.5 });
    const rx = half + 4;
    rect(rx, t, rightLabel, rowH, { fill: LIGHT_GREEN, border: true });
    rect(rx + rightLabel, t, half - 4 - rightLabel, rowH, { border: true });
    text(rightRows[i][0], rx + 4, t + rowH / 2 - 2.8, { size: 8, font: bold, color: GRAY });
    text(
      fit(font, rightRows[i][1], 8.5, half - 4 - rightLabel - 8),
      rx + rightLabel + 4,
      t + rowH / 2 - 3,
      { size: 8.5 },
    );
  }

  // ------------------------------------------------------------ items table
  const tableT = infoT + 3 * rowH + 8;
  const headH = 20;
  const itemRowH = 17.5;
  const maxRows = 10;
  const cols = [0.05, 0.115, 0.14, 0.3, 0.075, 0.16, 0.16].map((x) => x * W);
  const headers = ["No", "Tanggal", "Jenis Pengeluaran", "Deskripsi", "Qty Bon", "Nominal", "Bukti"];
  rect(0, tableT, W, headH, { fill: GREEN });
  {
    let cx = 0;
    for (let c = 0; c < cols.length; c++) {
      text(headers[c], cx, tableT + headH / 2 - 3, {
        size: 8.5,
        font: bold,
        color: WHITE,
        align: "center",
        width: cols[c],
      });
      cx += cols[c];
    }
  }
  const bodyT = tableT + headH;
  for (let i = 0; i < maxRows; i++) {
    const t = bodyT + i * itemRowH;
    rect(0, t, W, itemRowH, { border: true });
    let cx = 0;
    for (let c = 0; c < cols.length; c++) {
      if (c > 0) {
        page.drawLine({
          start: { x: M + cx, y: ty(t) },
          end: { x: M + cx, y: ty(t + itemRowH) },
          thickness: 0.4,
          color: BORDER,
        });
      }
      cx += cols[c];
    }
    const it = input.items[i];
    if (it) {
      const cy = t + itemRowH / 2 - 3;
      let x = 0;
      text(String(i + 1), x, cy, { size: 8.5, align: "center", width: cols[0] });
      x += cols[0];
      text(formatTanggalShort(it.tanggal), x, cy, { size: 8, align: "center", width: cols[1] });
      x += cols[1];
      text(fit(font, it.jenis, 8, cols[2] - 6), x + 3, cy, { size: 8 });
      x += cols[2];
      const descLines = wrap(font, it.deskripsi, 7.8, cols[3] - 6, 2);
      if (descLines.length === 1) {
        text(descLines[0], x + 3, cy, { size: 7.8 });
      } else {
        text(descLines[0], x + 3, t + 4.5, { size: 7.4 });
        text(descLines[1], x + 3, t + 12, { size: 7.4 });
      }
      x += cols[3];
      text(String(it.qty), x, cy, { size: 8.5, align: "center", width: cols[4] });
      x += cols[4];
      text(formatRupiah(it.nominal), x, cy, { size: 8.2, align: "center", width: cols[5] });
      x += cols[5];
      const buktiLines = wrap(font, it.bukti || "-", 6.8, cols[6] - 6, 2);
      if (buktiLines.length === 1) text(buktiLines[0], x + 3, cy, { size: 6.8, color: GRAY });
      else {
        text(buktiLines[0], x + 3, t + 4.5, { size: 6.6, color: GRAY });
        text(buktiLines[1], x + 3, t + 12, { size: 6.6, color: GRAY });
      }
    }
  }

  // -------------------------------------------------------------- total row
  const totalT = bodyT + maxRows * itemRowH;
  const totalH = 18;
  const lblX = W * 0.31;
  const lblW = W * 0.37;
  rect(lblX, totalT, lblW, totalH, { fill: LIGHT_GREEN, border: true });
  text("TOTAL PENGAJUAN", lblX, totalT + totalH / 2 - 3.2, {
    size: 9.5,
    font: bold,
    color: BLACK,
    align: "center",
    width: lblW,
  });
  rect(lblX + lblW, totalT, W * 0.24, totalH, { border: true });
  text(formatRupiah(input.total), lblX + lblW, totalT + totalH / 2 - 3.6, {
    size: 10.5,
    font: bold,
    color: BLACK,
    align: "center",
    width: W * 0.24,
  });

  // ---------------------------------------------------------------- statement
  const stT = totalT + totalH + 4;
  const statement =
    input.kategori === "Reimburse"
      ? "Dengan mengajukan reimbursement ini, saya menyatakan bahwa pengeluaran yang diajukan benar-benar digunakan untuk kepentingan pekerjaan/perusahaan dan bukti transaksi yang dilampirkan adalah benar."
      : "Dengan mengajukan budgeting ini, saya menyatakan bahwa budget yang diajukan benar-benar digunakan untuk kepentingan pekerjaan/perusahaan dan bukti transaksi yang dilampirkan adalah benar.";
  const stLines = wrap(italic, statement, 7.6, W - 10, 2);
  stLines.forEach((ln, i) => {
    text(ln, 5, stT + 3 + i * 9.6, { size: 7.6, font: italic, color: GRAY });
  });

  // ---------------------------------------------------------------- approval
  const persT = stT + 23;
  const persH = 12;
  rect(0, persT, W, persH, { fill: GREEN });
  text("PERSETUJUAN", 0, persT + persH / 2 - 3.2, {
    size: 9.5,
    font: bold,
    color: WHITE,
    align: "center",
    width: W,
  });

  const apprT = persT + persH + 4;
  const leftW = W * 0.34;
  const spvX = W * 0.36;
  const spvW = W * 0.17;
  const hrdX = W * 0.55;
  const hrdW = W * 0.18;
  const finX = W * 0.75;
  const finW = W * 0.25;
  const boxT = apprT + 14;
  const boxH = Math.max(90, H - boxT - 4);

  text("Diajukan Karyawan", 0, apprT + 4, { size: 8.5, font: bold, align: "center", width: leftW });
  text("Mengetahui", spvX, apprT + 4, { size: 8.5, font: bold, align: "center", width: W - spvX });

  // Left box: pengaju
  rect(0, boxT, leftW, boxH, { border: true });
  text(fit(bold, input.nama, 9, leftW - 10), 0, boxT + 14, { size: 9, font: bold, align: "center", width: leftW });
  text(fit(bold, input.divisi, 8.5, leftW - 10), 0, boxT + 29, { size: 8.5, font: bold, align: "center", width: leftW });
  text(formatTanggal(input.tanggalPengajuan), 0, boxT + 44, { size: 8.5, align: "center", width: leftW });

  function approvalBox(x: number, w: number, label: string) {
    rect(x, boxT, w, boxH, { border: true });
    rect(x, boxT, w, 12, { fill: LIGHT_GREEN, border: true });
    text(label, x, boxT + 6 - 2.6, { size: 7, font: bold, color: GRAY, align: "center", width: w });
  }
  approvalBox(spvX, spvW, "SPV/HEAD");
  approvalBox(hrdX, hrdW, "HRD");
  approvalBox(finX, finW, "FINANCE");

  function drawEntries(x: number, w: number, actors: DecisionEntry["actor"][]) {
    let cursor = boxT + 12 + 11;
    const bottom = boxT + boxH - 5;
    for (const e of input.history) {
      if (!actors.includes(e.actor)) continue;
      if (cursor > bottom - 9) break;
      const when = formatWibDateTime(e.at);
      text(when, x, cursor, { size: 6.9, font: bold, align: "center", width: w });
      cursor += 8.6;
      if (e.action === "approve") {
        const img = e.actorId ? sigImages.get(e.actorId) : undefined;
        if (img) {
          if (cursor + 20 > bottom) break;
          const sigH = Math.min(20, (img.height / img.width) * (w - 14));
          const sigW = Math.min(w - 14, (img.width / img.height) * 20);
          page.drawImage(img, {
            x: M + x + (w - sigW) / 2,
            y: ty(cursor + sigH),
            width: sigW,
            height: sigH,
          });
          cursor += sigH + 2;
        }
        if (cursor > bottom - 8) break;
        const label = e.actor === "Super Admin" ? `Approved by Super Admin (${e.by})` : e.by;
        text(fit(font, label, 7.2, w - 6), x, cursor, { size: 7.2, align: "center", width: w });
        cursor += 10.5;
      } else {
        const prefix = e.action === "reject" ? "Rejected by" : "Re-Submitted by";
        const lines = wrap(font, `${prefix} (${e.by})`, 7, w - 6, 2);
        for (const ln of lines) {
          if (cursor > bottom - 6) break;
          text(ln, x, cursor, { size: 7, align: "center", width: w });
          cursor += 8.6;
        }
        cursor += 2.5;
      }
    }
  }
  drawEntries(hrdX, hrdW, ["HRD", "Super Admin"]);
  drawEntries(finX, finW, ["Finance"]);

  // --------------------------------------------------------------- watermark
  if (input.watermark) {
    const wm = input.watermark === "rejected" ? "Rejected" : "Re-Submitted";
    const size = 118;
    const tw = bold.widthOfTextAtSize(wm, size);
    const color = input.watermark === "rejected" ? rgb(0.78, 0.08, 0.08) : rgb(0.45, 0.45, 0.45);
    page.drawText(wm, {
      x: PAGE_W / 2 - (tw / 2) * Math.cos((30 * Math.PI) / 180),
      y: PAGE_H / 2 - size * 0.32,
      size,
      font: bold,
      color,
      opacity: input.watermark === "rejected" ? 0.16 : 0.13,
      rotate: degrees(30),
    });
  }

  return pdf.save();
}

function formatTanggalShort(iso: string): string {
  const [y, m, d] = (iso || "").slice(0, 10).split("-");
  if (!y || !m || !d) return iso || "-";
  return `${d}/${m}/${y.slice(2)}`;
}

/** Dipakai juga oleh halaman untuk menampilkan nomor placeholder? (tidak, khusus server). */
export { formatNomor };
