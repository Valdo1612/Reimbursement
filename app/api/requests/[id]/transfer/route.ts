import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { uploadTransferProof } from "@/lib/workflow";
import { isAllowedBukti, toUploadedFile } from "@/lib/parse-request";

export const runtime = "nodejs";

/** Reimburse: HRD/Finance upload Bukti Transfer setelah approval Finance. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  if (user.role !== "hrd" && user.role !== "finance" && user.role !== "hrd_finance") {
    return NextResponse.json({ error: "Hanya HRD atau Finance yang dapat mengupload Bukti Transfer." }, { status: 403 });
  }
  const { id } = await ctx.params;
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }
  const f = fd.get("bukti");
  if (!f || typeof f === "string" || f.size === 0) {
    return NextResponse.json({ error: "Pilih file Bukti Transfer (JPG/JPEG/PNG/PDF)." }, { status: 400 });
  }
  if (!isAllowedBukti(f)) {
    return NextResponse.json({ error: "Bukti Transfer harus JPG/JPEG/PNG/PDF dan maksimal 4 MB." }, { status: 400 });
  }
  const file = await toUploadedFile(f);
  const at = String(fd.get("at") || "") || null;
  const res = await uploadTransferProof(id, user, { file, at });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
