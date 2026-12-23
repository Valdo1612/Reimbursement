import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import type { Role } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor || actor.role !== "superadmin") {
    return NextResponse.json({ error: "Khusus Super Admin." }, { status: 403 });
  }
  const rows = await query<{
    id: string;
    nama: string;
    username: string;
    email: string;
    division: string;
    role: Role;
    phone: string | null;
    password_plain: string | null;
    signature_file_id: string | null;
    signature_name: string | null;
    finance_same_as_hrd: boolean | null;
    menu_access: Record<string, boolean> | null;
    access_request: string | null;
  }>(
    `select u.id, u.nama, u.username, u.email, d.name as division, u.role, u.phone,
            u.password_plain, u.signature_file_id, u.signature_name, u.finance_same_as_hrd, u.menu_access,
            u.access_request
     from users u join divisions d on d.id = u.division_id
     order by u.created_at asc`,
  );
  return NextResponse.json({
    users: rows.map((r) => ({
      id: r.id,
      nama: r.nama,
      username: r.username,
      email: r.email,
      division: r.division,
      role: r.role,
      phone: r.phone,
      password: r.password_plain,
      signatureFileId: r.signature_file_id,
      signatureName: r.signature_name,
      financeSameAsHRD: r.finance_same_as_hrd,
      access: r.menu_access ?? {},
      accessRequest: r.access_request ?? null,
    })),
  });
}
