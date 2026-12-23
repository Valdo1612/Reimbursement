import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { deleteUserData } from "@/lib/workflow";
import { ROLES, type Role } from "@/lib/types";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const actor = await getCurrentUser();
  if (!actor || actor.role !== "superadmin") {
    return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as
    | {
        role?: string;
        access?: Record<string, boolean>;
        clearAccessRequest?: boolean;
        financeSameAsHRD?: boolean;
      }
    | null;
  if (!body) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });

  const target = await query<{ id: string; role: Role }>(`select id, role from users where id = $1`, [id]);
  if (!target[0]) return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  if (target[0].role === "superadmin" && body.role && body.role !== "superadmin") {
    return NextResponse.json({ error: "Peran Super Admin tidak dapat diturunkan." }, { status: 400 });
  }
  if (body.role !== undefined) {
    if (!ROLES.includes(body.role as Role)) {
      return NextResponse.json({ error: "Peran tidak valid." }, { status: 400 });
    }
    await query(`update users set role = $1, updated_at = now() where id = $2`, [body.role, id]);
  }
  if (body.access !== undefined) {
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(body.access)) clean[String(k)] = Boolean(v);
    await query(`update users set menu_access = $1::jsonb, updated_at = now() where id = $2`, [
      JSON.stringify(clean),
      id,
    ]);
  }
  if (typeof body.financeSameAsHRD === "boolean") {
    await query(`update users set finance_same_as_hrd = $1, updated_at = now() where id = $2`, [
      body.financeSameAsHRD,
      id,
    ]);
  }
  if (body.clearAccessRequest) {
    await query(`update users set access_request = null, updated_at = now() where id = $1`, [id]);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const actor = await getCurrentUser();
  if (!actor || actor.role !== "superadmin") {
    return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const rows = await query<{ id: string; clerk_user_id: string; role: Role }>(
    `select id, clerk_user_id, role from users where id = $1`,
    [id],
  );
  const target = rows[0];
  if (!target) return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  if (target.role === "superadmin") {
    return NextResponse.json({ error: "Akun Super Admin tidak dapat dihapus." }, { status: 400 });
  }
  try {
    const client = await clerkClient();
    await client.users.deleteUser(target.clerk_user_id).catch(() => undefined);
  } catch {
    // lanjut hapus data database
  }
  await deleteUserData(target.id);
  return NextResponse.json({ ok: true });
}
