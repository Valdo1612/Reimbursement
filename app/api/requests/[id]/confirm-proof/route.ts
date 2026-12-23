import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { confirmBudgetProof } from "@/lib/workflow";

export const runtime = "nodejs";

/** Budgeting: HRD/Finance klik CONFIRM PROOF -> Selesai. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  if (user.role !== "hrd" && user.role !== "finance" && user.role !== "hrd_finance") {
    return NextResponse.json({ error: "Hanya HRD atau Finance yang dapat mengonfirmasi bukti." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { at?: string } | null;
  const res = await confirmBudgetProof(id, user, { at: body?.at || null });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
