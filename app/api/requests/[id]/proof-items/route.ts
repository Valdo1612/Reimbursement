import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  addBudgetProofItem,
  deleteBudgetProofFile,
  reimburseBudgetProofRows,
  setBudgetProofAlasan,
  submitBudgetProofByOwner,
  uploadBudgetProofFiles,
  type UploadedFile,
} from "@/lib/workflow";
import { isAllowedBukti, toUploadedFile } from "@/lib/parse-request";

export const runtime = "nodejs";

/**
 * Budgeting: kelola bukti pengeluaran per baris oleh pemilik pengajuan.
 * POST multipart : action=upload (itemId, files[])
 * POST JSON      : action=delete | alasan | add-item | submit | reimburse
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    let fd: FormData;
    try {
      fd = await req.formData();
    } catch {
      return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
    }
    const action = String(fd.get("action") || "upload");
    if (action !== "upload") return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
    const itemId = String(fd.get("itemId") || "");
    if (!itemId) return NextResponse.json({ error: "Baris pengeluaran tidak ditemukan." }, { status: 400 });
    const rawFiles = fd.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
    if (rawFiles.length === 0) return NextResponse.json({ error: "Pilih minimal 1 file bukti." }, { status: 400 });
    if (rawFiles.length > 10) return NextResponse.json({ error: "Maksimal 10 file per upload." }, { status: 400 });
    const files: UploadedFile[] = [];
    for (const f of rawFiles) {
      if (!isAllowedBukti(f)) {
        return NextResponse.json({ error: "Bukti harus JPG/JPEG/PNG/PDF dan maksimal 4 MB." }, { status: 400 });
      }
      files.push(await toUploadedFile(f));
    }
    const res = await uploadBudgetProofFiles(id, user, itemId, files);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(body?.action || "");
  if (action === "delete") {
    const itemId = String(body?.itemId || "");
    const proofId = String(body?.proofId || "");
    const res = await deleteBudgetProofFile(id, user, itemId, proofId);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (action === "alasan") {
    const res = await setBudgetProofAlasan(id, user, String(body?.itemId || ""), String(body?.alasan || ""));
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (action === "add-item") {
    const res = await addBudgetProofItem(id, user, {
      tanggal: body?.tanggal ? String(body.tanggal) : null,
      jenis: String(body?.jenis || ""),
      deskripsi: String(body?.deskripsi || ""),
      qty: Number(body?.qty),
      satuan: Number(body?.satuan),
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (action === "submit") {
    const res = await submitBudgetProofByOwner(id, user);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(res);
  }
  if (action === "reimburse") {
    const itemIds = Array.isArray(body?.itemIds) ? body!.itemIds.map((x) => String(x)) : [];
    const res = await reimburseBudgetProofRows(id, user, itemIds);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(res);
  }
  return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
}
