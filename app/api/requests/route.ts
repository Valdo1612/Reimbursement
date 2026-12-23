import { NextResponse } from "next/server";
import { getCurrentUser, listRequests } from "@/lib/auth";
import { parseItemsFromForm, parseOptionalFile } from "@/lib/parse-request";
import { createRequest } from "@/lib/workflow";
import type { Kategori } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const requests = await listRequests(user.role === "pekerja" ? { ownerId: user.id } : {});
  return NextResponse.json({ requests });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  if (user.role === "superadmin") {
    return NextResponse.json({ error: "Super Admin tidak membuat pengajuan." }, { status: 403 });
  }

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }
  const kategori = String(fd.get("kategori") || "");
  if (kategori !== "Reimburse" && kategori !== "Budgeting") {
    return NextResponse.json({ error: "Pilih kategori Reimburse atau Budgeting." }, { status: 400 });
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

  const res = await createRequest(user, {
    kategori: kategori as Kategori,
    keperluan,
    nik,
    tanggalPengeluaran,
    submittedAt,
    items: parsed.items,
    flyer: flyer.file ?? null,
  });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
