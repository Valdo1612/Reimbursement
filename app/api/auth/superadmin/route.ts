import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export const runtime = "nodejs";

/** Cek apakah password Super Admin sudah pernah didaftarkan. */
export async function GET() {
  try {
    const rows = await query<{ exists: boolean }>(
      `select exists(
         select 1 from users
         where role = 'superadmin' and password_plain is not null and password_plain <> ''
       ) as exists`,
    );
    return NextResponse.json({ registered: Boolean(rows[0]?.exists) });
  } catch {
    return NextResponse.json({ registered: false });
  }
}
