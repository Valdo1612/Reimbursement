import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { sendWelcomeEmail, appUrl } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const actor = await getCurrentUser();
  if (!actor || actor.role !== "superadmin") {
    return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const rows = await query<{ nama: string; username: string; email: string; password_plain: string | null }>(
    `select nama, username, email, password_plain from users where id = $1`,
    [id],
  );
  const target = rows[0];
  if (!target) return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  if (!target.password_plain) {
    return NextResponse.json({ error: "Akun ini tidak memiliki password (login GitHub)." }, { status: 400 });
  }
  const res = await sendWelcomeEmail({
    to: target.email,
    nama: target.nama,
    username: target.username,
    password: target.password_plain,
    url: appUrl(new URL(req.url).origin),
  });
  if (!res.ok) return NextResponse.json({ error: res.error || "Gagal mengirim email." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
