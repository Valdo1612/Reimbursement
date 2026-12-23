import { NextResponse } from "next/server";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { FINANCE_DIVISION, HRD_DIVISION } from "@/lib/types";

export const runtime = "nodejs";

const SIG_DIVISIONS = new Set([HRD_DIVISION, FINANCE_DIVISION]);

/** Upload / ganti tanda tangan untuk HRD & Finance (dikonversi ke PNG agar bisa ditempel ke PDF). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const allowed =
    SIG_DIVISIONS.has(user.division) ||
    user.role === "hrd" ||
    user.role === "finance" ||
    user.role === "hrd_finance";
  if (!allowed) {
    return NextResponse.json(
      { error: `Tanda tangan hanya untuk Divisi ${HRD_DIVISION} dan Finance.` },
      { status: 403 },
    );
  }

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid." }, { status: 400 });
  }
  const file = fd.get("signature");
  if (!file || typeof file === "string" || file.size === 0) {
    return NextResponse.json({ error: "Pilih file tanda tangan." }, { status: 400 });
  }
  const okName = /\.(png|jpe?g|webp)$/i.test(file.name);
  const okType =
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    file.type === "image/jpg" ||
    file.type === "image/webp";
  if (!okType && !okName) {
    return NextResponse.json({ error: "Tanda tangan harus gambar (PNG/JPG/WEBP)." }, { status: 400 });
  }
  if (file.size > 2 * 1024 * 1024) {
    return NextResponse.json({ error: "Ukuran tanda tangan maksimal 2 MB." }, { status: 400 });
  }

  let png: Buffer;
  try {
    png = await sharp(Buffer.from(await file.arrayBuffer())).png().toBuffer();
  } catch {
    return NextResponse.json({ error: "Gambar tanda tangan tidak dapat dibaca." }, { status: 400 });
  }

  const name = file.name.replace(/\.[^.]+$/, "") + ".png";
  const oldFileId = user.signatureFileId;
  await withTransaction(async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into files (owner_id, name, mime, size, data) values ($1, $2, 'image/png', $3, $4) returning id`,
      [user.id, name, png.length, png],
    );
    await c.query(
      `update users set signature_file_id = $1, signature_name = $2, updated_at = now() where id = $3`,
      [inserted.rows[0].id, file.name, user.id],
    );
    if (oldFileId) {
      await c.query(`delete from files where id::text = $1 and owner_id = $2`, [oldFileId, user.id]);
    }
  });

  return NextResponse.json({ ok: true });
}
