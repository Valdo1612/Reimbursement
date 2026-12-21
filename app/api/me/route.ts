import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "not_registered" }, { status: 401 });
  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { phone?: string; nama?: string } | null;
  const phone = (body?.phone || "").trim();
  if (!phone) return NextResponse.json({ error: "No. HP wajib diisi." }, { status: 400 });
  if (!/^[0-9+\-\s()]{8,20}$/.test(phone)) {
    return NextResponse.json({ error: "Format No. HP tidak valid (angka, 8–20 digit)." }, { status: 400 });
  }
  const nama = (body?.nama ?? "").trim();
  if (nama) {
    await query(`update users set phone = $1, nama = $2, updated_at = now() where id = $3`, [phone, nama, user.id]);
    await query(`update requests set nama = $1 where owner_id = $2`, [nama, user.id]);
  } else {
    await query(`update users set phone = $1, updated_at = now() where id = $2`, [phone, user.id]);
  }
  return NextResponse.json({ ok: true });
}
