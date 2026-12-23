import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { query, withTransaction } from "./db";
import type { AppUser, Kategori, RejectedBy, RequestItem, RequestItemProof, AppRequest, Role, Status } from "./types";

type UserRow = {
  id: string;
  clerk_user_id: string;
  nama: string;
  username: string;
  email: string;
  division: string;
  role: Role;
  phone: string | null;
  signature_file_id: string | null;
  signature_name: string | null;
  finance_same_as_hrd: boolean | null;
  menu_access: Record<string, boolean> | null;
  password_plain: string | null;
};

const USER_SELECT = `
  select u.id, u.clerk_user_id, u.nama, u.username, u.email, d.name as division, u.role,
         u.phone, u.signature_file_id, u.signature_name, u.finance_same_as_hrd,
         u.menu_access, u.password_plain
  from users u
  join divisions d on d.id = u.division_id
`;

function mapUser(row: UserRow, includePassword = false): AppUser {
  return {
    id: row.id,
    clerkUserId: row.clerk_user_id,
    nama: row.nama,
    username: row.username,
    email: row.email,
    division: row.division,
    role: row.role,
    phone: row.phone,
    signatureFileId: row.signature_file_id,
    signatureName: row.signature_name,
    financeSameAsHRD: row.finance_same_as_hrd,
    access: row.menu_access ?? {},
    ...(includePassword ? { password: row.password_plain } : {}),
  };
}

export async function getCurrentUser(opts?: { includePassword?: boolean }): Promise<AppUser | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const existing = await query<UserRow>(`${USER_SELECT} where u.clerk_user_id = $1`, [userId]);
  if (existing[0]) return mapUser(existing[0], opts?.includePassword);

  // Akun yang belum terdaftar di Neon: hanya GitHub milik Super Admin yang boleh masuk.
  const client = await clerkClient();
  let clerkUser;
  try {
    clerkUser = await client.users.getUser(userId);
  } catch {
    return null;
  }

  const allowedGithub = (process.env.SUPERADMIN_GITHUB ?? "Valdo1612").toLowerCase();
  const allowedEmail = (process.env.SUPERADMIN_EMAIL ?? "revaldoovaldo@gmail.com").toLowerCase();
  const github = clerkUser.externalAccounts.find(
    (a) => a.provider === "oauth_github" || a.provider.startsWith("github"),
  );
  const primaryEmail = clerkUser.emailAddresses
    .find((e) => e.id === clerkUser.primaryEmailAddressId)
    ?.emailAddress?.toLowerCase();
  const githubUsername = (
    (github?.username as string | undefined) ??
    github?.emailAddress?.split("@")[0] ??
    ""
  ).toLowerCase();
  const isGithubSuper =
    Boolean(github) &&
    ((githubUsername && githubUsername === allowedGithub) || primaryEmail === allowedEmail);

  if (!isGithubSuper) return null;

  // Buat baris Super Admin di Neon sekali saja.
  const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim();
  const nama = fullName || "Super Admin";
  const username = (githubUsername || "superadmin").replace(/[^a-z0-9._-]/g, "") || "superadmin";
  const email = primaryEmail || clerkUser.emailAddresses[0]?.emailAddress || "superadmin@as.net.id";

  await withTransaction(async (c) => {
    let div = await c.query<{ id: number }>("select id from divisions where name = $1", ["Admin"]);
    if (div.rows.length === 0) {
      div = await c.query<{ id: number }>(
        "insert into divisions (name, is_core, sort_order) values ('Admin', false, 9) returning id",
      );
    }
    const divisionId = div.rows[0].id;
    let uname = username;
    const taken = await c.query<{ id: string }>(
      "select id from users where lower(username) = lower($1) and clerk_user_id <> $2",
      [uname, userId],
    );
    if (taken.rows.length > 0) uname = `${username}-admin`;
    await c.query(
      `insert into users (clerk_user_id, nama, username, email, division_id, role)
       values ($1, $2, $3, $4, $5, 'superadmin')
       on conflict (clerk_user_id) do nothing`,
      [userId, nama, uname, email, divisionId],
    );
  });

  const created = await query<UserRow>(`${USER_SELECT} where u.clerk_user_id = $1`, [userId]);
  return created[0] ? mapUser(created[0], opts?.includePassword) : null;
}

type RequestRow = {
  id: string;
  nomor_form: string;
  owner_id: string;
  owner_username: string;
  nama: string;
  divisi: string;
  owner_phone: string | null;
  kategori: Kategori;
  keperluan: string;
  nik: string | null;
  tanggal_pengajuan: string;
  submitted_at: string | null;
  tanggal_pengeluaran: string | null;
  total_nominal: string | number;
  total_awal: string | number | null;
  status: Status;
  rejected_by: RejectedBy | null;
  pdf_file_id: string | null;
  flyer_file_id: string | null;
  flyer_nama: string | null;
  bukti_transfer_file_id: string | null;
  bukti_transfer_nama: string | null;
  bukti_transfer_at: string | null;
  bukti_transfer_by: string | null;
  bukti_transfer_actor: RejectedBy | null;
  bukti_transfer_actor_id: string | null;
  proof_reject_reason: string | null;
  proof_reject_by: string | null;
  proof_reject_at: string | null;
  decision_history: unknown;
  created_at: string | Date;
  updated_at: string | Date;
};

type ItemRow = {
  id: string;
  request_id: string;
  urutan: number;
  tanggal: string;
  jenis: string;
  deskripsi: string;
  qty: number;
  harga_satuan: string | number;
  nominal: string | number;
  bukti_file_id: string | null;
  bukti_nama: string | null;
  bukti_alasan: string | null;
  reimburse_nomor: string | null;
};

type ItemProofRow = {
  id: string;
  item_id: string;
  file_id: string;
  nama: string;
};

export async function listRequests(opts: { ownerId?: string }): Promise<AppRequest[]> {
  const where = opts.ownerId ? "where r.owner_id = $1" : "";
  const params = opts.ownerId ? [opts.ownerId] : [];
  const rows = await query<RequestRow>(
    `select r.id, r.nomor_form, r.owner_id, r.owner_username, r.nama, r.divisi,
            u.phone as owner_phone, r.kategori, r.keperluan, r.nik,
            to_char(r.tanggal_pengajuan, 'YYYY-MM-DD') as tanggal_pengajuan,
            r.submitted_at,
            to_char(r.tanggal_pengeluaran, 'YYYY-MM-DD') as tanggal_pengeluaran,
            r.total_nominal, r.total_awal, r.status, r.rejected_by, r.pdf_file_id,
            r.flyer_file_id, r.flyer_nama,
            r.bukti_transfer_file_id, r.bukti_transfer_nama, r.bukti_transfer_at,
            r.bukti_transfer_by, r.bukti_transfer_actor, r.bukti_transfer_actor_id,
            r.proof_reject_reason, r.proof_reject_by, r.proof_reject_at,
            r.decision_history,
            r.created_at, r.updated_at
     from requests r
     join users u on u.id = r.owner_id
     ${where}
     order by r.created_at desc`,
    params,
  );
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const items = await query<ItemRow>(
    `select id, request_id, urutan, to_char(tanggal, 'YYYY-MM-DD') as tanggal, jenis, deskripsi,
            qty, harga_satuan, nominal, bukti_file_id, bukti_nama, bukti_alasan, reimburse_nomor
     from request_items where request_id = any($1::uuid[]) order by urutan asc`,
    [ids],
  );
  const itemIds = items.map((it) => it.id);
  const proofRows =
    itemIds.length > 0
      ? await query<ItemProofRow>(
          `select id, item_id, file_id, nama from request_item_bukti
           where item_id = any($1::uuid[]) order by urutan asc, created_at asc`,
          [itemIds],
        )
      : [];
  const proofsByItem = new Map<string, RequestItemProof[]>();
  for (const p of proofRows) {
    const list = proofsByItem.get(p.item_id) ?? [];
    list.push({ id: p.id, fileId: p.file_id, nama: p.nama });
    proofsByItem.set(p.item_id, list);
  }
  const byReq = new Map<string, RequestItem[]>();
  for (const it of items) {
    const list = byReq.get(it.request_id) ?? [];
    const proofs = [...(proofsByItem.get(it.id) ?? [])];
    if (proofs.length === 0 && it.bukti_file_id) {
      proofs.push({ id: `legacy:${it.bukti_file_id}`, fileId: it.bukti_file_id, nama: it.bukti_nama || "Bukti" });
    }
    list.push({
      id: it.id,
      urutan: it.urutan,
      tanggal: it.tanggal,
      jenis: it.jenis,
      deskripsi: it.deskripsi,
      qty: it.qty,
      satuan: Number(it.harga_satuan),
      nominal: Number(it.nominal),
      buktiFileId: it.bukti_file_id,
      buktiNama: it.bukti_nama,
      buktiFiles: proofs,
      buktiAlasan: it.bukti_alasan,
      reimburseNomor: it.reimburse_nomor,
    });
    byReq.set(it.request_id, list);
  }
  return rows.map((r) => ({
    id: r.id,
    no: r.nomor_form,
    ownerId: r.owner_id,
    ownerUsername: r.owner_username,
    nama: r.nama,
    divisi: r.divisi,
    ownerPhone: r.owner_phone,
    kategori: r.kategori,
    keperluan: r.keperluan,
    nik: r.nik,
    tanggalPengajuan: r.tanggal_pengajuan,
    submittedAt: r.submitted_at,
    tanggalPengeluaran: r.tanggal_pengeluaran,
    nominal: Number(r.total_nominal),
    totalAwal: Number(r.total_awal ?? r.total_nominal),
    status: r.status,
    rejectedBy: r.rejected_by,
    pdfFileId: r.pdf_file_id,
    flyerFileId: r.flyer_file_id,
    flyerNama: r.flyer_nama,
    buktiTransferFileId: r.bukti_transfer_file_id,
    buktiTransferNama: r.bukti_transfer_nama,
    buktiTransferAt: r.bukti_transfer_at,
    buktiTransferBy: r.bukti_transfer_by,
    buktiTransferActor: r.bukti_transfer_actor,
    buktiTransferActorId: r.bukti_transfer_actor_id,
    proofRejectReason: r.proof_reject_reason,
    proofRejectBy: r.proof_reject_by,
    proofRejectAt: r.proof_reject_at,
    history: Array.isArray(r.decision_history) ? r.decision_history : [],
    items: byReq.get(r.id) ?? [],
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}
