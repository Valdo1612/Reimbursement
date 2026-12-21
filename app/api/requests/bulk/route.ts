import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { applyAction, type ActionKind } from "@/lib/workflow";

export const runtime = "nodejs";

const KINDS: ActionKind[] = ["approve", "reject", "resubmit", "superadmin_approve", "superadmin_reject"];

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  if (user.role === "pekerja") {
    return NextResponse.json({ error: "Aksi tidak diizinkan." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { ids?: string[]; action?: string } | null;
  const ids = Array.isArray(body?.ids) ? body!.ids.filter((x) => typeof x === "string") : [];
  const action = body?.action as ActionKind | undefined;
  if (ids.length === 0) return NextResponse.json({ error: "Pilih minimal satu pengajuan." }, { status: 400 });
  if (!action || !KINDS.includes(action)) return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids) {
    const res = await applyAction(id, user, action);
    results.push(res.ok ? { id, ok: true } : { id, ok: false, error: res.error });
  }
  const failed = results.filter((r) => !r.ok);
  return NextResponse.json({ ok: failed.length === 0, results });
}
