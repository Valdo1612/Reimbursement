import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "File tidak valid." }, { status: 400 });

  const rows = await query<{
    id: string;
    owner_id: string | null;
    name: string;
    mime: string;
    data: Buffer;
    own_request_file: boolean;
    own_item_file: boolean;
  }>(
    `select f.id, f.owner_id, f.name, f.mime, f.data,
            exists(select 1 from requests r where r.owner_id = $2 and (r.pdf_file_id = f.id::text or r.bukti_transfer_file_id = f.id::text)) as own_request_file,
            exists(select 1 from request_items it join requests r on r.id = it.request_id where r.owner_id = $2 and it.bukti_file_id = f.id::text) as own_item_file
     from files f where f.id::text = $1`,
    [id, user.id],
  );
  const file = rows[0];
  if (!file) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });

  const privileged =
    user.role === "hrd" || user.role === "finance" || user.role === "hrd_finance" || user.role === "superadmin";
  const allowed = privileged || file.owner_id === user.id || file.own_request_file || file.own_item_file;
  if (!allowed) return NextResponse.json({ error: "Tidak punya akses ke file ini." }, { status: 403 });

  const download = new URL(req.url).searchParams.get("download") === "1";
  const bytes = new Uint8Array(file.data);
  const asciiName = file.name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "'");
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": file.mime || "application/octet-stream",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
