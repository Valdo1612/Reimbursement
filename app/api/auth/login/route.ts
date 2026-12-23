import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { query } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { identifier?: string; password?: string } | null;
  const identifier = (body?.identifier || "").trim();
  const password = body?.password || "";
  if (!password) return NextResponse.json({ error: "Masukkan password." }, { status: 400 });

  type LoginRow = {
    id: string;
    clerk_user_id: string;
    role: string;
    password_plain: string | null;
  };
  let user: LoginRow | undefined;
  if (identifier) {
    const rows = await query<LoginRow>(
      `select id, clerk_user_id, role, password_plain from users
       where lower(username) = lower($1) or lower(email) = lower($1) limit 1`,
      [identifier],
    );
    user = rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Akun tidak ditemukan. Periksa username/email, atau buat akun baru." },
        { status: 404 },
      );
    }
  } else {
    // Super Admin cukup memasukkan password yang sudah didaftarkan.
    const rows = await query<LoginRow>(
      `select id, clerk_user_id, role, password_plain from users
       where role = 'superadmin' and password_plain = $1 limit 1`,
      [password],
    );
    user = rows[0];
    if (!user) {
      return NextResponse.json({ error: "Masukkan Email/Username dan password." }, { status: 401 });
    }
  }
  if (user.role === "superadmin" && !user.password_plain) {
    return NextResponse.json(
      { error: "Super Admin harus masuk dengan tombol Continue with GitHub." },
      { status: 403 },
    );
  }
  if (!user.password_plain || user.password_plain !== password) {
    return NextResponse.json({ error: "Password salah." }, { status: 401 });
  }

  try {
    const client = await clerkClient();
    const token = await client.signInTokens.createSignInToken({
      userId: user.clerk_user_id,
      expiresInSeconds: 300,
    });
    return NextResponse.json({ ok: true, ticket: token.token });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat sesi login." },
      { status: 500 },
    );
  }
}
