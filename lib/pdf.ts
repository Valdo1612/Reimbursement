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
import {
  formatLocalDateId,
  formatLocalTimeId,
  formatNomor,
  formatRupiah,
  formatTanggal,
} from "./format";

export type PdfItem = {
  tanggal: string;
  jenis: string;
  deskripsi: string;
  qty: number;
  nominal: number;
  bukti: string;
  buktiFileId?: string | null;
};

export type PdfFileData = {
  name: string;
  mime: string;
  data: Uint8Array;
};

export type PdfTransfer = {
  fileId: string;
  name: string;
  at: string;
  by: string;
  actor: "HRD" | "Finance" | "Super Admin";
  actorId?: string;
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
  watermark: "rejected" | "resubmitted" | "proof_required" | "paid" | null;
  files?: Record<string, PdfFileData>;
  flyerFileId?: string | null;
  flyerNama?: string | null;
  transfer?: PdfTransfer | null;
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

function isPdfFile(f: PdfFileData): boolean {
  if ((f.mime || "").toLowerCase().includes("pdf")) return true;
  const d = f.data;
  return d.length > 3 && d[0] === 0x25 && d[1] === 0x50 && d[2] === 0x44 && d[3] === 0x46;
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
  const files = input.files ?? {};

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
      const buktiText = it.bukti || "";
      const buktiLines = wrap(font, buktiText, 6.8, cols[6] - 6, 2);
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

  type ColEntry = {
    kind: "approve" | "reject" | "resubmit" | "transfer";
    by: string;
    at: string;
    actor: string;
    actorId?: string;
    actorLabel?: string;
  };
  const hrdCol: ColEntry[] = [];
  const finCol: ColEntry[] = [];
  for (const e of input.history) {
    const entry: ColEntry = {
      kind: e.action,
      by: e.by,
      at: e.at,
      actor: e.actor,
      actorId: e.actorId,
    };
    if (e.actor === "Finance") finCol.push(entry);
    else if (e.actor === "HRD" || e.actor === "Super Admin") hrdCol.push(entry);
  }

  const transfer = input.transfer;
  if (transfer) {
    const tEntry: ColEntry = {
      kind: "transfer",
      by: transfer.by,
      at: transfer.at,
      actor: transfer.actor,
      actorId: transfer.actorId,
    };
    if (transfer.actor === "Finance") {
      // Ganti entri approve Finance dengan entri bukti transfer (tanda tangan + waktu upload).
      const idx = finCol.findIndex((x) => x.kind === "approve" && x.actor === "Finance");
      if (idx >= 0) finCol.splice(idx, 1);
      finCol.push(tEntry);
    } else if (transfer.actor === "HRD") {
      const idx = hrdCol.findIndex((x) => x.kind === "approve" && x.actor === "HRD");
      if (idx >= 0) hrdCol.splice(idx, 1);
      hrdCol.push(tEntry);
    } else {
      hrdCol.push(tEntry);
    }
  }

  // Budgeting ditolak: kolom -d1- dan -d2- sama-sama diisi nama penolak + tanggal + jam.
  const rejectEntry =
    input.kategori === "Budgeting" && input.watermark === "rejected"
      ? [...input.history].reverse().find((e) => e.action === "reject")
      : undefined;
  if (rejectEntry) {
    const rej: ColEntry = {
      kind: "reject",
      by: rejectEntry.by,
      at: rejectEntry.at,
      actor: rejectEntry.actor,
      actorId: rejectEntry.actorId,
    };
    hrdCol.length = 0;
    finCol.length = 0;
    hrdCol.push(rej);
    finCol.push(rej);
  }

  function drawEntries(x: number, w: number, entries: ColEntry[]) {
    if (entries.length === 0) return;
    const bottom = boxT + boxH - 4;
    let cursor = boxT + 12 + 4;
    const many = entries.length > 1;
    const sigMax = entries.length > 2 ? 11 : many ? 15 : 22;
    const nameSize = entries.length > 2 ? 6 : 6.8;
    const dateSize = entries.length > 2 ? 5.6 : 6.2;
    const timeSize = entries.length > 2 ? 5.6 : 6.2;

    for (const e of entries) {
      const isSign = e.kind === "approve" || e.kind === "transfer";
      const img = isSign && e.actorId ? sigImages.get(e.actorId) : undefined;
      const nameText = isSign ? e.by : `${e.kind === "reject" ? "Rejected by" : "Re-Submitted by"} (${e.by})`;
      const nameLines = wrap(isSign ? bold : font, nameText, nameSize, w - 6, 2);
      const imgH = img ? Math.min(sigMax, ((img.height / img.width) * (w - 14))) : 0;
      const estimated = (img ? imgH + 1.5 : 0) + nameLines.length * (nameSize + 2) + (dateSize + 2) + (timeSize + 2) + 3;
      if (cursor + estimated > bottom + 2) {
        if (cursor > boxT + 16) break;
      }

      if (img) {
        const sigW = Math.min(w - 10, (img.width / img.height) * imgH);
        page.drawImage(img, {
          x: M + x + (w - sigW) / 2,
          y: ty(cursor + imgH),
          width: sigW,
          height: imgH,
        });
        cursor += imgH + 1.5;
      }
      for (const ln of nameLines) {
        text(ln, x, cursor, { size: nameSize, font: isSign ? bold : font, align: "center", width: w });
        cursor += nameSize + 2;
      }
      text(formatLocalDateId(e.at), x, cursor, { size: dateSize, align: "center", width: w });
      cursor += dateSize + 2;
      text(formatLocalTimeId(e.at), x, cursor, { size: timeSize, font: bold, align: "center", width: w });
      cursor += timeSize + 5;
    }
  }
  drawEntries(hrdX, hrdW, hrdCol);
  drawEntries(finX, finW, finCol);

  // ==========================================================================
  // HALAMAN TAMBAHAN: bukti transfer, flayer event, dan lampiran bukti item.
  // ==========================================================================

  async function embedAnyImage(f: PdfFileData): Promise<PDFImage | null> {
    try {
      const mime = (f.mime || "").toLowerCase();
      const d = f.data;
      if (mime.includes("png") || (d[0] === 0x89 && d[1] === 0x50)) return await pdf.embedPng(d);
      if (mime.includes("jpeg") || mime.includes("jpg") || (d[0] === 0xff && d[1] === 0xd8)) return await pdf.embedJpg(d);
    } catch {
      // gambar rusak: lewati
    }
    return null;
  }

  function newLandscapePage(): PDFPage {
    return pdf.addPage([PAGE_W, PAGE_H]);
  }

  function drawPageHeader(p: PDFPage, label: string) {
    const hh = 26;
    p.drawRectangle({ x: M, y: PAGE_H - M - hh, width: W, height: hh, color: GREEN });
    p.drawText(fit(bold, label, 9.5, W - 16), {
      x: M + 8,
      y: PAGE_H - M - hh + 9,
      size: 9.5,
      font: bold,
      color: WHITE,
    });
  }

  function contentBox() {
    const topStrip = 26 + 8;
    return {
      x: M,
      yBottom: M,
      w: W,
      h: PAGE_H - M * 2 - topStrip,
    };
  }

  function drawImageFit(p: PDFPage, img: PDFImage, box: { x: number; yBottom: number; w: number; h: number }) {
    const s = Math.min(box.w / img.width, box.h / img.height);
    const dw = img.width * s;
    const dh = img.height * s;
    p.drawImage(img, {
      x: box.x + (box.w - dw) / 2,
      y: box.yBottom + (box.h - dh) / 2,
      width: dw,
      height: dh,
    });
  }

  async function appendPdfFile(f: PdfFileData): Promise<{ first: PDFPage | null; count: number }> {
    try {
      const src = await PDFDocument.load(f.data, { ignoreEncryption: true });
      const copied = await pdf.copyPages(src, src.getPageIndices());
      let first: PDFPage | null = null;
      for (const cp of copied) {
        const added = pdf.addPage(cp);
        if (!first) first = added;
      }
      return { first, count: copied.length };
    } catch {
      return { first: null, count: 0 };
    }
  }

  function appendTransferOrProofPage(f: PdfFileData, label: string, img: PDFImage) {
    const p = newLandscapePage();
    drawPageHeader(p, label);
    drawImageFit(p, img, contentBox());
  }

  if (input.kategori === "Budgeting") {
    // Halaman 2: flayer event (bila ada) + bukti transfer (overlay bila flayer ada).
    const flyer = input.flyerFileId ? files[input.flyerFileId] : undefined;
    const transferData = transfer ? files[transfer.fileId] : undefined;
    let page2: PDFPage | null = null;

    if (flyer) {
      const flyerImg = await embedAnyImage(flyer);
      if (flyerImg) {
        page2 = newLandscapePage();
        drawPageHeader(page2, `HALAMAN 2 - FLYER EVENT: ${flyer.name}`);
        drawImageFit(page2, flyerImg, contentBox());
      } else if (isPdfFile(flyer)) {
        const { first } = await appendPdfFile(flyer);
        page2 = first ?? pdf.getPage(pdf.getPageCount() - 1);
      }
    }

    if (transferData) {
      const tImg = await embedAnyImage(transferData);
      if (tImg) {
        if (!page2) {
          page2 = newLandscapePage();
          drawPageHeader(page2, `HALAMAN 2 - BUKTI TRANSFER: ${transferData.name}`);
          drawImageFit(page2, tImg, contentBox());
        } else {
          // Flayer sudah ada di halaman 2: tempel bukti transfer di area yang sama (overlay, flayer tidak dihapus).
          const b = contentBox();
          const overlayBox = {
            x: b.x + b.w * 0.11,
            yBottom: b.yBottom + b.h * 0.11,
            w: b.w * 0.78,
            h: b.h * 0.78,
          };
          page2.drawRectangle({
            x: overlayBox.x,
            y: overlayBox.yBottom,
            width: overlayBox.w,
            height: overlayBox.h,
            borderColor: BORDER,
            borderWidth: 0.6,
            opacity: 0,
          });
          drawImageFit(page2, tImg, overlayBox);
        }
      } else if (isPdfFile(transferData)) {
        await appendPdfFile(transferData);
      }
    }
  } else if (transfer) {
    // Reimburse: bukti transfer muncul di halaman berikutnya.
    const transferData = files[transfer.fileId];
    if (transferData) {
      const tImg = await embedAnyImage(transferData);
      if (tImg) {
        appendTransferOrProofPage(transferData, `BUKTI TRANSFER: ${transferData.name}`, tImg);
      } else if (isPdfFile(transferData)) {
        await appendPdfFile(transferData);
      }
    }
  }

  // Lampiran bukti per baris (Reimburse sejak pengajuan; Budgeting setelah upload bukti).
  for (let i = 0; i < input.items.length; i++) {
    const it = input.items[i];
    if (!it.buktiFileId) continue;
    const f = files[it.buktiFileId];
    if (!f) continue;
    const label = `LAMPIRAN BUKTI - Baris ${i + 1} - ${f.name}`;
    const img = await embedAnyImage(f);
    if (img) {
      appendTransferOrProofPage(f, label, img);
    } else if (isPdfFile(f)) {
      await appendPdfFile(f);
    }
  }

  // ------------------------------------------------------------------ watermark (semua halaman)
  if (input.watermark) {
    let wm = "Rejected";
    let color = rgb(0.78, 0.08, 0.08);
    let opacity = 0.16;
    let size = 118;
    if (input.watermark === "resubmitted") {
      wm = "Re-Submitted";
      color = rgb(0.45, 0.45, 0.45);
      opacity = 0.13;
      size = 108;
    } else if (input.watermark === "proof_required") {
      wm = "PROOF REQUIRED";
      color = rgb(0.78, 0.1, 0.1);
      opacity = 0.17;
      size = 72;
    } else if (input.watermark === "paid") {
      wm = "PAID";
      color = rgb(0.05, 0.45, 0.16);
      opacity = 0.18;
      size = 140;
    }
    const rad = (32 * Math.PI) / 180;
    for (const p of pdf.getPages()) {
      const pw = p.getWidth();
      const ph = p.getHeight();
      const tw = bold.widthOfTextAtSize(wm, size);
      p.drawText(wm, {
        x: pw / 2 - (tw / 2) * Math.cos(rad) + (size * 0.32) * Math.sin(rad),
        y: ph / 2 - (tw / 2) * Math.sin(rad) - size * 0.32,
        size,
        font: bold,
        color,
        opacity,
        rotate: degrees(32),
      });
    }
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
