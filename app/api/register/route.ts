import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { query, withTransaction } from "@/lib/db";
import { sendWelcomeEmail, appUrl } from "@/lib/email";
import { toUploadedFile } from "@/lib/parse-request";
import { storeFile } from "@/lib/workflow";
import { FINANCE_DIVISION, HRD_DIVISION, needsSignature, type Role } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }

  const nama = String(fd.get("nama") || "").trim();
  const username = String(fd.get("username") || "").trim();
  const email = String(fd.get("email") || "").trim();
  const division = String(fd.get("division") || "").trim();
  const password = String(fd.get("password") || "");
  const confirm = String(fd.get("confirm") || "");
  const financeAnswer = String(fd.get("financeSameAsHRD") || "");
  const signature = fd.get("signature");

  if (!username) return NextResponse.json({ error: "Username wajib diisi." }, { status: 400 });
  if (/\s/.test(username)) return NextResponse.json({ error: "Username tidak boleh mengandung spasi." }, { status: 400 });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Format email tidak valid." }, { status: 400 });
  }
  if (!division) return NextResponse.json({ error: "Pilih Divisi/Departement." }, { status: 400 });
  if (!password) return NextResponse.json({ error: "Password wajib diisi." }, { status: 400 });
  if (!/^[A-Z]/.test(password)) return NextResponse.json({ error: "Password harus diawali huruf kapital." }, { status: 400 });
  if (!/[!@#$%^&*.,><?]/.test(password)) {
    return NextResponse.json({ error: "Password harus berisi tanda baca (!@#$%^&*.,><?)." }, { status: 400 });
  }
  if (password.length < 8) return NextResponse.json({ error: "Password minimal 8 karakter." }, { status: 400 });
  if (password !== confirm) return NextResponse.json({ error: "Password tidak sama." }, { status: 400 });

  const div = await query<{ id: number }>(`select id from divisions where name = $1`, [division]);
  if (div.length === 0) return NextResponse.json({ error: "Divisi tidak ditemukan." }, { status: 400 });

  const sigRequired = needsSignature(division);
  let sigFile: { name: string; mime: string; data: Buffer } | null = null;
  if (signature && typeof signature !== "string" && signature.size > 0) {
    const okType = signature.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(signature.name);
    if (!okType) return NextResponse.json({ error: "Tanda tangan harus gambar (PNG/JPG)." }, { status: 400 });
    if (signature.size > 2 * 1024 * 1024) {
      return NextResponse.json({ error: "Ukuran tanda tangan maksimal 2 MB." }, { status: 400 });
    }
    sigFile = await toUploadedFile(signature);
  }
  if (sigRequired && !sigFile) {
    return NextResponse.json(
      { error: `Tanda tangan wajib diunggah untuk Divisi ${HRD_DIVISION} atau Finance.` },
      { status: 400 },
    );
  }

  const dup = await query<{ username: string; email: string }>(
    `select username, email from users where lower(username) = lower($1) or lower(email) = lower($2) limit 1`,
    [username, email],
  );
  if (dup.length > 0) {
    return NextResponse.json(
      {
        error:
          dup[0].username.toLowerCase() === username.toLowerCase()
            ? "Username sudah dipakai. Pilih username lain."
            : "Email sudah terdaftar. Gunakan email lain atau Sign In.",
      },
      { status: 409 },
    );
  }

  let role: Role = "pekerja";
  let financeSame: boolean | null = null;
  if (division === HRD_DIVISION) {
    financeSame = financeAnswer === "true";
    role = financeSame ? "hrd_finance" : "hrd";
  } else if (division === FINANCE_DIVISION) {
    financeSame = financeAnswer === "true";
    role = financeSame ? "finance" : "pekerja";
  }

  const client = await clerkClient();
  let clerkUserId: string;
  try {
    // Username tampilan bebas (boleh titik) disimpan di Neon. Clerk butuh username huruf/angka/-/_.
    const safeUsername =
      (username.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 30) || "user") +
      "_" +
      Math.random().toString(36).slice(2, 6);
    const created = await client.users.createUser({
      username: safeUsername,
      emailAddress: [email],
      password,
      firstName: nama.split(" ")[0] || undefined,
      lastName: nama.split(" ").slice(1).join(" ") || undefined,
      skipPasswordChecks: true,
      skipLegalChecks: true,
    });
    clerkUserId = created.id;
  } catch (err) {
    const e = err as { errors?: { longMessage?: string; message?: string }[]; message?: string; clerkTraceId?: string };
    const msg = e.errors?.[0]?.longMessage || e.errors?.[0]?.message || e.message || "Gagal membuat akun login.";
    console.error("Clerk createUser gagal:", msg, e.clerkTraceId || "");
    return NextResponse.json({ error: `Gagal membuat akun: ${msg}` }, { status: 400 });
  }

  try {
    await withTransaction(async (c) => {
      let sigId: string | null = null;
      if (sigFile) sigId = await storeFile(c, null, sigFile);
      const inserted = await c.query<{ id: string }>(
        `insert into users (clerk_user_id, nama, username, email, division_id, role, password_plain,
                            signature_file_id, signature_name, finance_same_as_hrd)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
        [
          clerkUserId,
          nama || username,
          username,
          email,
          div[0].id,
          role,
          password,
          sigId,
          sigFile?.name ?? null,
          financeSame,
        ],
      );
      if (sigId) {
        await c.query(`update files set owner_id = $1 where id = $2`, [inserted.rows[0].id, sigId]);
      }
    });
  } catch (err) {
    try {
      await client.users.deleteUser(clerkUserId);
    } catch {
      // abaikan
    }
    return NextResponse.json(
      { error: err instanceof Error ? `Gagal menyimpan akun: ${err.message}` : "Gagal menyimpan akun." },
      { status: 500 },
    );
  }

  const emailRes = await sendWelcomeEmail({
    to: email,
    nama,
    username,
    password,
    url: appUrl(new URL(req.url).origin),
  });

  let ticket: string | null = null;
  try {
    const token = await client.signInTokens.createSignInToken({
      userId: clerkUserId,
      expiresInSeconds: 300,
    });
    ticket = token.token;
  } catch {
    ticket = null;
  }

  return NextResponse.json({
    ok: true,
    ticket,
    emailSent: emailRes.ok,
    emailError: emailRes.ok ? undefined : emailRes.error,
  });
}
