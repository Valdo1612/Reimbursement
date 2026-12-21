import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { applyAction, type ActionKind } from "@/lib/workflow";

export const runtime = "nodejs";

const KINDS: ActionKind[] = ["approve", "reject", "resubmit", "superadmin_approve", "superadmin_reject"];

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { action?: string } | null;
  const action = body?.action as ActionKind | undefined;
  if (!action || !KINDS.includes(action)) {
    return NextResponse.json({ error: "Aksi tidak valid." }, { status: 400 });
  }
  if (user.role === "pekerja") {
    return NextResponse.json({ error: "Aksi tidak diizinkan." }, { status: 403 });
  }
  const res = await applyAction(id, user, action);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true, status: res.status });
}
