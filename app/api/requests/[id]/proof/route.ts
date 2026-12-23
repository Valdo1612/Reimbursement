import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { uploadBudgetProofByOwner, type UploadedFile } from "@/lib/workflow";
import { isAllowedBukti, toUploadedFile } from "@/lib/parse-request";

export const runtime = "nodejs";

/** Budgeting: user mengupload bukti pengeluaran (field proof_0 .. proof_n). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }
  const countRaw = Number(fd.get("count") || 0);
  const count = Number.isFinite(countRaw) && countRaw > 0 && countRaw <= 10 ? Math.floor(countRaw) : 10;
  const files: (UploadedFile | null)[] = [];
  for (let i = 0; i < count; i++) {
    const f = fd.get(`proof_${i}`);
    if (!f || typeof f === "string" || f.size === 0) {
      files.push(null);
      continue;
    }
    if (!isAllowedBukti(f)) {
      return NextResponse.json({ error: `Bukti baris ${i + 1} harus JPG/JPEG/PNG/PDF dan maksimal 4 MB.` }, { status: 400 });
    }
    files.push(await toUploadedFile(f));
  }
  const res = await uploadBudgetProofByOwner(id, user, files);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
