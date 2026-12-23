import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { applyAction, type ActionKind, type UploadedFile } from "@/lib/workflow";
import { isAllowedBukti, toUploadedFile } from "@/lib/parse-request";

export const runtime = "nodejs";

const KINDS: ActionKind[] = ["approve", "reject", "resubmit", "superadmin_approve", "superadmin_reject"];

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  if (user.role === "pekerja") {
    return NextResponse.json({ error: "Aksi tidak diizinkan." }, { status: 403 });
  }

  let ids: string[] = [];
  let action = "";
  let at: string | null = null;
  let bukti: UploadedFile | null = null;
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    try {
      const raw = JSON.parse(String(fd.get("ids") || "[]"));
      if (Array.isArray(raw)) ids = raw.filter((x): x is string => typeof x === "string");
    } catch {
      ids = [];
    }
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
    const body = (await req.json().catch(() => null)) as { ids?: string[]; action?: string; at?: string } | null;
    ids = Array.isArray(body?.ids) ? body!.ids.filter((x) => typeof x === "string") : [];
    action = body?.action || "";
    at = body?.at || null;
  }

  if (ids.length === 0) return NextResponse.json({ error: "Pilih minimal satu pengajuan." }, { status: 400 });
  if (!action || !KINDS.includes(action as ActionKind)) return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids) {
    const res = await applyAction(id, user, action as ActionKind, { at, bukti });
    results.push(res.ok ? { id, ok: true } : { id, ok: false, error: res.error });
  }
  const failed = results.filter((r) => !r.ok);
  return NextResponse.json({ ok: failed.length === 0, results });
}
