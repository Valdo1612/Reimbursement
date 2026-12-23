import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { applyAction, type ActionKind } from "@/lib/workflow";
import { isAllowedBukti, toUploadedFile } from "@/lib/parse-request";
import type { UploadedFile } from "@/lib/workflow";

export const runtime = "nodejs";

const KINDS: ActionKind[] = ["approve", "reject", "resubmit", "superadmin_approve", "superadmin_reject"];

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;

  let action = "";
  let at: string | null = null;
  let bukti: UploadedFile | null = null;
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    action = String(fd.get("action") || "");
    at = String(fd.get("at") || "") || null;
    const f = fd.get("bukti");
    if (f && typeof f !== "string" && f.size > 0) {
      if (!isAllowedBukti(f)) {
        return NextResponse.json({ error: "Bukti Transfer harus JPG/JPEG/PNG/PDF dan maksimal 4 MB." }, { status: 400 });
      }
      bukti = await toUploadedFile(f);
    }
  } else {
    const body = (await req.json().catch(() => null)) as { action?: string; at?: string } | null;
    action = body?.action || "";
    at = body?.at || null;
  }

  if (!action || !KINDS.includes(action as ActionKind)) {
    return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
  }
  if (user.role === "pekerja") {
    return NextResponse.json({ error: "Aksi tidak diizinkan." }, { status: 403 });
  }
  const res = await applyAction(id, user, action as ActionKind, { at, bukti });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true, status: res.status });
}
