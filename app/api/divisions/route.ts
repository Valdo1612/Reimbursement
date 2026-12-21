import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { FINANCE_DIVISION, HRD_DIVISION } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const rows = await query<{ name: string }>(`select name from divisions order by sort_order asc, name asc`);
  return NextResponse.json({ divisions: rows.map((r) => r.name) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "superadmin") return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { name?: string } | null;
  const name = (body?.name || "").trim();
  if (!name) return NextResponse.json({ error: "Nama divisi tidak boleh kosong." }, { status: 400 });
  const dup = await query<{ id: number }>(`select id from divisions where lower(name) = lower($1)`, [name]);
  if (dup.length > 0) return NextResponse.json({ error: "Divisi tersebut sudah ada." }, { status: 409 });
  await query(
    `insert into divisions (name, is_core, sort_order) values ($1, false, (select coalesce(max(sort_order), 100) + 1 from divisions))`,
    [name],
  );
  return NextResponse.json({ ok: true, name });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "superadmin") return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  const name = new URL(req.url).searchParams.get("name") || "";
  if (name === HRD_DIVISION || name === FINANCE_DIVISION) {
    return NextResponse.json({ error: "Divisi inti HRD dan Finance tidak dapat dihapus." }, { status: 400 });
  }
  const used = await query<{ n: string }>(
    `select count(*)::text as n from users u join divisions d on d.id = u.division_id where d.name = $1`,
    [name],
  );
  if (Number(used[0]?.n || 0) > 0) {
    return NextResponse.json({ error: "Divisi masih dipakai akun lain. Pindahkan akun dulu." }, { status: 409 });
  }
  const del = await query<{ id: number }>(`delete from divisions where name = $1 returning id`, [name]);
  if (del.length === 0) return NextResponse.json({ error: "Divisi tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
