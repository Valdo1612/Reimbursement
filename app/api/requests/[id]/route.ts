import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { parseItemsFromForm, parseOptionalFile } from "@/lib/parse-request";
import { updateRequestByOwner, updateRequestItemsBySuperAdmin } from "@/lib/workflow";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const body = (await req.json().catch(() => null)) as
      | { items?: { id: string; jenis: string; deskripsi: string; qty: number; nominal: number }[] }
      | null;
    if (!body?.items || !Array.isArray(body.items)) {
      return NextResponse.json({ error: "Data item tidak valid." }, { status: 400 });
    }
    for (const it of body.items) {
      if (!it.id) return NextResponse.json({ error: "ID item tidak valid." }, { status: 400 });
      if (!String(it.jenis || "").trim()) return NextResponse.json({ error: "Jenis pengeluaran wajib diisi." }, { status: 400 });
      if (!String(it.deskripsi || "").trim()) return NextResponse.json({ error: "Deskripsi wajib diisi." }, { status: 400 });
      if (!(Number(it.qty) >= 1)) return NextResponse.json({ error: "Qty minimal 1." }, { status: 400 });
      if (!(Number(it.nominal) >= 0)) return NextResponse.json({ error: "Nominal tidak valid." }, { status: 400 });
    }
    const res = await updateRequestItemsBySuperAdmin(user, id, body.items);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json(res);
  }

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }
  const keperluan = String(fd.get("keperluan") || "").trim();
  if (!keperluan) return NextResponse.json({ error: "Keperluan wajib diisi." }, { status: 400 });
  const nik = String(fd.get("nik") || "").trim() || null;
  const tanggalPengeluaran = String(fd.get("tanggalPengeluaran") || "").trim() || null;
  const submittedAt = String(fd.get("submittedAt") || "").trim() || null;
  if (tanggalPengeluaran && !/^\d{4}-\d{2}-\d{2}$/.test(tanggalPengeluaran)) {
    return NextResponse.json({ error: "Tanggal pengeluaran tidak valid." }, { status: 400 });
  }
  const parsed = await parseItemsFromForm(fd);
  if (!parsed.items) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const flyer = await parseOptionalFile(fd, "flyer");
  if (flyer.error) return NextResponse.json({ error: flyer.error }, { status: 400 });
  const res = await updateRequestByOwner(user, id, {
    keperluan,
    nik,
    tanggalPengeluaran,
    submittedAt,
    items: parsed.items,
    flyer: flyer.file ?? null,
    flyerHapus: String(fd.get("flyerHapus") || "") === "1",
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
