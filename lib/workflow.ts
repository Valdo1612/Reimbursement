import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "./db";
import { formatNomor, isValidLocalIso, localIsoNow, pdfFileName, todayWib } from "./format";
import { generateRequestPdf, type PdfFileData } from "./pdf";
import { pushStatus } from "./convex-client";
import type { AppUser, DecisionEntry, Kategori, RejectedBy, Status } from "./types";

export type ActionKind = "approve" | "reject" | "resubmit" | "superadmin_approve" | "superadmin_reject";

export type UploadedFile = { name: string; mime: string; data: Buffer };

export type ItemInput = {
  tanggal: string;
  jenis: string;
  deskripsi: string;
  qty: number;
  satuan: number;
  nominal: number;
  buktiNama?: string | null;
  file?: UploadedFile | null;
  existingBuktiFileId?: string | null;
};

export async function storeFile(
  client: PoolClient,
  ownerId: string | null,
  file: UploadedFile,
): Promise<string> {
  const res = await client.query<{ id: string }>(
    `insert into files (owner_id, name, mime, size, data) values ($1, $2, $3, $4, $5) returning id`,
    [ownerId, file.name, file.mime, file.data.length, file.data],
  );
  return res.rows[0].id;
}

/**
 * Timestamp lokal perangkat (ISO 8601 + offset, contoh 2026-12-22T10:15:30+07:00).
 * Nilai dari klien dipakai apa adanya bila valid dan wajar (selisih maks. 15 menit dari jam server).
 * Bila tidak ada / tidak wajar, pakai jam server dalam WIB (+07:00).
 */
function serverLocalNowWib(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}T${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}+07:00`;
}

function resolveLocalAt(raw?: string | null): string {
  if (isValidLocalIso(raw)) {
    const t = Date.parse(raw);
    if (Math.abs(Date.now() - t) <= 15 * 60 * 1000) return raw;
  }
  return serverLocalNowWib();
}

/** Timestamp Submit pengajuan: pakai waktu lokal perangkat apa adanya bila valid. */
function resolveSubmittedAt(raw?: string | null): string {
  if (isValidLocalIso(raw)) return raw;
  return serverLocalNowWib();
}

export async function regeneratePdf(requestId: string): Promise<void> {
  const rows = await query<{
    id: string;
    nomor_form: string;
    kategori: Kategori;
    owner_id: string;
    nama: string;
    divisi: string;
    nik: string | null;
    keperluan: string;
    tanggal_pengajuan: string;
    submitted_at: string | null;
    tanggal_pengeluaran: string | null;
    total_nominal: string | number;
    status: Status;
    rejected_by: RejectedBy | null;
    pdf_file_id: string | null;
    decision_history: DecisionEntry[] | null;
    flyer_file_id: string | null;
    flyer_nama: string | null;
    bukti_transfer_file_id: string | null;
    bukti_transfer_nama: string | null;
    bukti_transfer_at: string | null;
    bukti_transfer_by: string | null;
    bukti_transfer_actor: RejectedBy | null;
    bukti_transfer_actor_id: string | null;
  }>(
    `select id, nomor_form, kategori, owner_id, nama, divisi, nik, keperluan,
            to_char(tanggal_pengajuan, 'YYYY-MM-DD') as tanggal_pengajuan,
            submitted_at,
            to_char(tanggal_pengeluaran, 'YYYY-MM-DD') as tanggal_pengeluaran,
            total_nominal, status, rejected_by, pdf_file_id, decision_history,
            flyer_file_id, flyer_nama, bukti_transfer_file_id, bukti_transfer_nama,
            bukti_transfer_at, bukti_transfer_by, bukti_transfer_actor, bukti_transfer_actor_id
     from requests where id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return;

  const items = await query<{
    id: string;
    urutan: number;
    tanggal: string;
    jenis: string;
    deskripsi: string;
    qty: number;
    nominal: string | number;
    bukti_nama: string | null;
    bukti_file_id: string | null;
    bukti_alasan: string | null;
    reimburse_nomor: string | null;
  }>(
    `select id, urutan, to_char(tanggal, 'YYYY-MM-DD') as tanggal, jenis, deskripsi, qty, nominal, bukti_nama, bukti_file_id,
            bukti_alasan, reimburse_nomor
     from request_items where request_id = $1 order by urutan asc`,
    [requestId],
  );

  const proofRows = await query<{ item_id: string; file_id: string; nama: string }>(
    `select b.item_id, b.file_id, b.nama from request_item_bukti b
     join request_items i on i.id = b.item_id
     where i.request_id = $1 order by b.urutan asc, b.created_at asc`,
    [requestId],
  );
  const proofsByItem = new Map<string, { fileId: string; nama: string }[]>();
  for (const p of proofRows) {
    const list = proofsByItem.get(p.item_id) ?? [];
    list.push({ fileId: p.file_id, nama: p.nama });
    proofsByItem.set(p.item_id, list);
  }

  const history: DecisionEntry[] = Array.isArray(r.decision_history) ? r.decision_history : [];
  const actorIds = Array.from(
    new Set(
      [
        ...history.map((h) => h.actorId),
        r.bukti_transfer_actor_id,
      ].filter((x): x is string => Boolean(x)),
    ),
  );
  const signatures: Record<string, Uint8Array> = {};
  if (actorIds.length > 0) {
    const sigRows = await query<{ id: string; data: Buffer }>(
      `select u.id, f.data from users u
       join files f on f.id::text = u.signature_file_id
       where u.id = any($1::uuid[])`,
      [actorIds],
    );
    for (const s of sigRows) signatures[s.id] = Uint8Array.from(s.data);
  }

  // Kumpulkan semua file yang perlu disisipkan ke PDF.
  const fileIds = Array.from(
    new Set(
      [
        r.bukti_transfer_file_id,
        r.flyer_file_id,
        ...items.map((it) => it.bukti_file_id),
        ...proofRows.map((p) => p.file_id),
      ].filter((x): x is string => Boolean(x)),
    ),
  );
  const files: Record<string, PdfFileData> = {};
  if (fileIds.length > 0) {
    const fileRows = await query<{ id: string; name: string; mime: string; data: Buffer }>(
      `select id, name, mime, data from files where id::text = any($1::text[])`,
      [fileIds],
    );
    for (const f of fileRows) {
      files[f.id] = { name: f.name, mime: f.mime, data: Uint8Array.from(f.data) };
    }
  }

  const last = history[history.length - 1];
  let watermark: "rejected" | "resubmitted" | "proof_required" | "paid" | null = null;
  if (r.status === "rejected") watermark = "rejected";
  else if (last?.action === "resubmit") watermark = "resubmitted";
  else if (r.kategori === "Budgeting" && r.status === "pending_proof") watermark = "proof_required";
  else if (r.kategori === "Reimburse" && r.status === "done" && r.bukti_transfer_file_id) watermark = "paid";

  const transfer =
    r.bukti_transfer_file_id && files[r.bukti_transfer_file_id]
      ? {
          fileId: r.bukti_transfer_file_id,
          name: r.bukti_transfer_nama || files[r.bukti_transfer_file_id].name,
          at: r.bukti_transfer_at || new Date().toISOString(),
          by: r.bukti_transfer_by || "-",
          actor: (r.bukti_transfer_actor || "Finance") as "HRD" | "Finance" | "Super Admin",
          actorId: r.bukti_transfer_actor_id || undefined,
        }
      : null;

  const bytes = await generateRequestPdf({
    nomor: r.nomor_form,
    kategori: r.kategori,
    nama: r.nama,
    divisi: r.divisi,
    keperluan: r.keperluan,
    nik: r.nik,
    tanggalPengajuan: r.tanggal_pengajuan,
    submittedAt: r.submitted_at,
    tanggalPengeluaran: r.tanggal_pengeluaran,
    items: items.map((it) => ({
      tanggal: it.tanggal,
      jenis: it.jenis,
      deskripsi: it.deskripsi,
      qty: it.qty,
      nominal: Number(it.nominal),
      bukti: it.bukti_nama || (r.kategori === "Reimburse" ? "-" : ""),
      buktiFileId: it.bukti_file_id,
      proofFiles: proofsByItem.get(it.id) ?? [],
      alasan: it.bukti_alasan,
      reimburseNomor: it.reimburse_nomor,
    })),
    total: Number(r.total_nominal),
    history,
    signatures,
    watermark,
    files,
    flyerFileId: r.flyer_file_id,
    flyerNama: r.flyer_nama,
    transfer,
  });

  const buf = Buffer.from(bytes);
  const name = pdfFileName(r.nomor_form);
  if (r.pdf_file_id) {
    await query(`update files set data = $1, size = $2, name = $3, mime = 'application/pdf' where id = $4`, [
      buf,
      buf.length,
      name,
      r.pdf_file_id,
    ]);
  } else {
    const inserted = await query<{ id: string }>(
      `insert into files (owner_id, name, mime, size, data)
       values ($1, $2, 'application/pdf', $3, $4) returning id`,
      [r.owner_id, name, buf.length, buf],
    );
    await query(`update requests set pdf_file_id = $1 where id = $2`, [inserted[0].id, requestId]);
  }
}

export async function createRequest(
  actor: AppUser,
  input: {
    kategori: Kategori;
    keperluan: string;
    nik?: string | null;
    tanggalPengeluaran?: string | null;
    submittedAt?: string | null;
    items: ItemInput[];
    flyer?: UploadedFile | null;
  },
): Promise<{ ok: true; id: string; nomor: string; pdfFileId: string | null } | { ok: false; error: string }> {
  const today = todayWib();
  const submittedAt = resolveSubmittedAt(input.submittedAt);
  try {
    const created = await withTransaction(async (client) => {
      const counter = await client.query<{ n: number }>(
        `select next_request_number($1, $2::date) as n`,
        [input.kategori, today],
      );
      const urut = Number(counter.rows[0].n);
      if (urut > 10000) throw new Error("Nomor urut pengajuan tahun ini sudah melewati 10000.");
      const nomor = formatNomor(urut, input.kategori, today);
      const total = input.items.reduce((sum, it) => sum + it.nominal, 0);
      let flyerFileId: string | null = null;
      if (input.flyer) {
        flyerFileId = await storeFile(client, actor.id, input.flyer);
      }
      const req = await client.query<{ id: string }>(
        `insert into requests (nomor_form, kategori, owner_id, owner_username, nama, divisi, nik, keperluan,
                               tanggal_pengajuan, submitted_at, tanggal_pengeluaran, total_nominal, total_awal, status, flyer_file_id, flyer_nama)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10, $11::date, $12, $12, 'pending_hrd', $13, $14)
         returning id`,
        [
          nomor,
          input.kategori,
          actor.id,
          actor.username,
          actor.nama,
          actor.division,
          input.nik?.trim() || null,
          input.keperluan,
          today,
          submittedAt,
          input.tanggalPengeluaran || null,
          total,
          flyerFileId,
          input.flyer?.name || null,
        ],
      );
      const requestId = req.rows[0].id;
      let urutan = 0;
      for (const it of input.items) {
        urutan += 1;
        let buktiFileId: string | null = null;
        if (it.file) buktiFileId = await storeFile(client, actor.id, it.file);
        await client.query(
          `insert into request_items (request_id, urutan, tanggal, jenis, deskripsi, qty, harga_satuan, nominal, bukti_file_id, bukti_nama)
           values ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10)`,
          [
            requestId,
            urutan,
            it.tanggal,
            it.jenis,
            it.deskripsi,
            it.qty,
            it.satuan,
            it.nominal,
            buktiFileId,
            it.buktiNama || null,
          ],
        );
      }
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'submit', $4)`,
        [requestId, actor.id, actor.role, `Submit ${input.kategori}`],
      );
      return { id: requestId, nomor };
    });

    await regeneratePdf(created.id);
    const fileRow = await query<{ pdf_file_id: string | null }>(
      `select pdf_file_id from requests where id = $1`,
      [created.id],
    );
    await pushStatus({
      username: actor.username,
      requestId: created.id,
      nomor: created.nomor,
      status: "pending_hrd",
      note: `Pengajuan baru ${created.nomor} menunggu approval HRD.`,
    });
    return { ok: true, id: created.id, nomor: created.nomor, pdfFileId: fileRow[0]?.pdf_file_id ?? null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan pengajuan." };
  }
}

export async function updateRequestByOwner(
  actor: AppUser,
  requestId: string,
  input: {
    keperluan: string;
    nik?: string | null;
    tanggalPengeluaran?: string | null;
    submittedAt?: string | null;
    items: ItemInput[];
    flyer?: UploadedFile | null;
    flyerHapus?: boolean;
  },
): Promise<{ ok: true; nomor: string; pdfFileId: string | null } | { ok: false; error: string }> {
  const submittedAtLocal = input.submittedAt && isValidLocalIso(input.submittedAt) ? input.submittedAt : null;
  const rows = await query<{
    id: string;
    owner_id: string;
    status: Status;
    nomor_form: string;
    pdf_file_id: string | null;
    flyer_file_id: string | null;
  }>(`select id, owner_id, status, nomor_form, pdf_file_id, flyer_file_id from requests where id = $1`, [
    requestId,
  ]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.owner_id !== actor.id) return { ok: false, error: "Anda hanya dapat mengedit pengajuan sendiri." };
  if (!["pending_hrd", "pending_finance", "rejected"].includes(r.status)) {
    return { ok: false, error: "Pengajuan yang sudah dibayar / selesai tidak dapat diedit." };
  }

  try {
    const wasRejected = r.status === "rejected";
    let removedFlyer: string | null = null;
    await withTransaction(async (client) => {
      const old = await client.query<{ bukti_file_id: string | null }>(
        `select bukti_file_id from request_items where request_id = $1`,
        [requestId],
      );
      const oldFiles = old.rows.map((x) => x.bukti_file_id).filter((x): x is string => Boolean(x));
      const keepFiles = new Set(
        input.items
          .map((it) => it.existingBuktiFileId)
          .filter((x): x is string => Boolean(x) && oldFiles.includes(x as string)),
      );
      const deleteFiles = oldFiles.filter((f) => !keepFiles.has(f));
      if (deleteFiles.length > 0) {
        await client.query(`delete from files where id::text = any($1::text[])`, [deleteFiles]);
      }
      await client.query(`delete from request_items where request_id = $1`, [requestId]);
      const total = input.items.reduce((sum, it) => sum + it.nominal, 0);
      let flyerFileId = r.flyer_file_id;
      let flyerNama: string | null = null;
      if (flyerFileId) {
        const fl = await client.query<{ name: string }>(`select name from files where id::text = $1`, [flyerFileId]);
        flyerNama = fl.rows[0]?.name ?? null;
      }
      if (input.flyer) {
        flyerFileId = await storeFile(client, actor.id, input.flyer);
        flyerNama = input.flyer.name;
      } else if (input.flyerHapus) {
        if (flyerFileId) removedFlyer = flyerFileId;
        flyerFileId = null;
        flyerNama = null;
      }
      await client.query(
        `update requests set keperluan = $1, nik = $2, tanggal_pengeluaran = $3::date, total_nominal = $4,
                             total_awal = $4, status = $5, rejected_by = $6, decision_history = $7::jsonb,
                             flyer_file_id = $8, flyer_nama = $9, updated_at = now(),
                             submitted_at = coalesce($11, submitted_at)
         where id = $10`,
        [
          input.keperluan,
          input.nik?.trim() || null,
          input.tanggalPengeluaran || null,
          total,
          wasRejected ? "pending_hrd" : r.status,
          wasRejected ? null : undefined,
          wasRejected ? "[]" : JSON.stringify(await getHistory(requestId)),
          flyerFileId,
          flyerNama,
          requestId,
          submittedAtLocal,
        ],
      );
      let urutan = 0;
      for (const it of input.items) {
        urutan += 1;
        let buktiFileId: string | null = null;
        if (it.file) buktiFileId = await storeFile(client, actor.id, it.file);
        else if (it.existingBuktiFileId && keepFiles.has(it.existingBuktiFileId)) buktiFileId = it.existingBuktiFileId;
        await client.query(
          `insert into request_items (request_id, urutan, tanggal, jenis, deskripsi, qty, harga_satuan, nominal, bukti_file_id, bukti_nama)
           values ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10)`,
          [
            requestId,
            urutan,
            it.tanggal,
            it.jenis,
            it.deskripsi,
            it.qty,
            it.satuan,
            it.nominal,
            buktiFileId,
            it.buktiNama || null,
          ],
        );
      }
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'edit', $4)`,
        [requestId, actor.id, actor.role, wasRejected ? "Edit & submit ulang" : "Edit pengajuan"],
      );
    });
    if (removedFlyer) {
      await query(`delete from files where id::text = $1`, [removedFlyer]);
    }
    await regeneratePdf(requestId);
    await pushStatus({
      username: actor.username,
      requestId,
      nomor: r.nomor_form,
      status: wasRejected ? "pending_hrd" : r.status,
      note: `Pengajuan ${r.nomor_form} diperbarui.`,
    });
    return { ok: true, nomor: r.nomor_form, pdfFileId: r.pdf_file_id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan perubahan." };
  }
}

async function getHistory(requestId: string): Promise<DecisionEntry[]> {
  const rows = await query<{ decision_history: DecisionEntry[] | null }>(
    `select decision_history from requests where id = $1`,
    [requestId],
  );
  const h = rows[0]?.decision_history;
  return Array.isArray(h) ? h : [];
}

/** Super Admin mengedit rincian item (Jenis, Deskripsi, Qty, Nominal) dari Request List. */
export async function updateRequestItemsBySuperAdmin(
  actor: AppUser,
  requestId: string,
  items: { id: string; jenis: string; deskripsi: string; qty: number; nominal: number }[],
): Promise<{ ok: true; pdfFileId: string | null } | { ok: false; error: string }> {
  if (actor.role !== "superadmin") return { ok: false, error: "Khusus Super Admin." };
  const rows = await query<{ id: string; owner_username: string; nomor_form: string; pdf_file_id: string | null }>(
    `select id, owner_username, nomor_form, pdf_file_id from requests where id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  try {
    const total = await withTransaction(async (client) => {
      for (const it of items) {
        const qty = Math.max(1, Math.round(Number(it.qty) || 1));
        const nominal = Math.max(0, Math.round(Number(it.nominal) || 0));
        const satuan = Math.round(nominal / qty);
        await client.query(
          `update request_items set jenis = $1, deskripsi = $2, qty = $3, harga_satuan = $4, nominal = $5
           where id = $6 and request_id = $7`,
          [it.jenis, it.deskripsi, qty, satuan, nominal, it.id, requestId],
        );
      }
      const sum = await client.query<{ total: string }>(
        `select coalesce(sum(nominal), 0)::text as total from request_items where request_id = $1`,
        [requestId],
      );
      const newTotal = Number(sum.rows[0].total);
      await client.query(`update requests set total_nominal = $1, updated_at = now() where id = $2`, [
        newTotal,
        requestId,
      ]);
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, 'superadmin', 'edit', 'Super Admin mengedit rincian item')`,
        [requestId, actor.id],
      );
      return newTotal;
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: r.owner_username,
      requestId,
      nomor: r.nomor_form,
      status: "updated",
      note: `Rincian pengajuan ${r.nomor_form} diperbarui Super Admin (total ${total}).`,
    });
    return { ok: true, pdfFileId: r.pdf_file_id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan item." };
  }
}

export type ActionResult =
  | { ok: true; status: Status; nomor: string; username: string }
  | { ok: false; error: string };

export async function applyAction(
  requestId: string,
  actor: AppUser,
  action: ActionKind,
  opts: { at?: string | null; bukti?: UploadedFile | null } = {},
): Promise<ActionResult> {
  const rows = await query<{
    id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
    rejected_by: RejectedBy | null;
    decision_history: DecisionEntry[] | null;
  }>(
    `select id, owner_username, nomor_form, kategori, status, rejected_by, decision_history
     from requests where id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  const history: DecisionEntry[] = Array.isArray(r.decision_history) ? r.decision_history : [];
  const at = resolveLocalAt(opts.at);
  let newStatus: Status = r.status;
  let rejectedBy: RejectedBy | null = r.rejected_by;
  let actorLabel: DecisionEntry["actor"];
  let entryAction: DecisionEntry["action"];
  let eventAksi: string;
  let note = "";
  let transfer:
    | { file: UploadedFile; actorLabel: "HRD" | "Finance" | "Super Admin" }
    | null = null;

  const budgetingFinal = (status: Status) => r.kategori === "Budgeting" && status === "pending_finance";

  if (actor.role === "hrd") {
    actorLabel = "HRD";
    if (action === "approve") {
      if (r.status !== "pending_hrd") return { ok: false, error: "Pengajuan ini tidak menunggu approval HRD." };
      newStatus = "pending_finance";
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = "approve_hrd";
      note = "Disetujui HRD - menunggu approval Finance.";
    } else if (action === "reject") {
      if (r.status !== "pending_hrd") return { ok: false, error: "Pengajuan ini tidak menunggu approval HRD." };
      newStatus = "rejected";
      rejectedBy = "HRD";
      entryAction = "reject";
      eventAksi = "reject_hrd";
      note = "Ditolak HRD.";
    } else if (action === "resubmit") {
      if (r.status !== "rejected" || r.rejected_by !== "HRD")
        return { ok: false, error: "Hanya pengajuan yang ditolak HRD yang dapat di-re-submit." };
      newStatus = "pending_hrd";
      rejectedBy = null;
      entryAction = "resubmit";
      eventAksi = "resubmit";
      note = "Re-Submitted oleh HRD - kembali pending.";
    } else {
      return { ok: false, error: "Aksi tidak diizinkan." };
    }
  } else if (actor.role === "finance") {
    actorLabel = "Finance";
    if (action === "approve") {
      if (r.status !== "pending_finance")
        return { ok: false, error: "Pengajuan ini tidak menunggu approval Finance." };
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = "approve_finance";
      if (budgetingFinal(r.status)) {
        if (!opts.bukti) {
          return { ok: false, error: "Approval Budgeting wajib menyertakan file Bukti Transfer (JPG/JPEG/PNG/PDF)." };
        }
        newStatus = "pending_proof";
        transfer = { file: opts.bukti, actorLabel: "Finance" };
        note = "Disetujui Finance - bukti transfer diunggah, menunggu bukti pengeluaran user (Pending - Bukti Pengeluaran Budgeting).";
      } else {
        newStatus = "approved_finance";
        note = "Disetujui Finance - menunggu Upload Bukti Transfer.";
      }
    } else if (action === "reject") {
      if (r.status !== "pending_finance")
        return { ok: false, error: "Pengajuan ini tidak menunggu approval Finance." };
      newStatus = "rejected";
      rejectedBy = "Finance";
      entryAction = "reject";
      eventAksi = "reject_finance";
      note = "Ditolak Finance.";
    } else if (action === "resubmit") {
      if (r.status !== "rejected" || r.rejected_by !== "Finance")
        return { ok: false, error: "Hanya pengajuan yang ditolak Finance yang dapat di-re-submit." };
      newStatus = "pending_finance";
      rejectedBy = null;
      entryAction = "resubmit";
      eventAksi = "cancel_reject";
      note = "Re-Submitted oleh Finance - kembali pending.";
    } else {
      return { ok: false, error: "Aksi tidak diizinkan." };
    }
  } else if (actor.role === "hrd_finance") {
    // Satu akun untuk dua tahap: HRD (pending_hrd) lalu Finance (pending_finance).
    const hrdStage = r.status === "pending_hrd";
    const finStage = r.status === "pending_finance";
    if (action === "approve") {
      if (!hrdStage && !finStage)
        return { ok: false, error: "Pengajuan ini tidak menunggu approval HRD atau Finance." };
      actorLabel = hrdStage ? "HRD" : "Finance";
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = hrdStage ? "approve_hrd" : "approve_finance";
      if (!hrdStage && budgetingFinal(r.status)) {
        if (!opts.bukti) {
          return { ok: false, error: "Approval Budgeting wajib menyertakan file Bukti Transfer (JPG/JPEG/PNG/PDF)." };
        }
        newStatus = "pending_proof";
        transfer = { file: opts.bukti, actorLabel: "Finance" };
        note =
          "Disetujui HRD & Finance - bukti transfer diunggah, menunggu bukti pengeluaran user (Pending - Bukti Pengeluaran Budgeting).";
      } else {
        newStatus = hrdStage ? "pending_finance" : "approved_finance";
        note = hrdStage
          ? "Disetujui HRD - menunggu approval Finance."
          : "Disetujui Finance - menunggu Upload Bukti Transfer.";
      }
    } else if (action === "reject") {
      if (!hrdStage && !finStage)
        return { ok: false, error: "Pengajuan ini tidak menunggu approval HRD atau Finance." };
      actorLabel = hrdStage ? "HRD" : "Finance";
      newStatus = "rejected";
      rejectedBy = hrdStage ? "HRD" : "Finance";
      entryAction = "reject";
      eventAksi = hrdStage ? "reject_hrd" : "reject_finance";
      note = hrdStage ? "Ditolak HRD." : "Ditolak Finance.";
    } else if (action === "resubmit") {
      if (r.status !== "rejected" || (r.rejected_by !== "HRD" && r.rejected_by !== "Finance"))
        return { ok: false, error: "Hanya pengajuan yang ditolak HRD atau Finance yang dapat di-re-submit." };
      const by = r.rejected_by;
      actorLabel = by;
      newStatus = by === "HRD" ? "pending_hrd" : "pending_finance";
      rejectedBy = null;
      entryAction = "resubmit";
      eventAksi = by === "HRD" ? "resubmit" : "cancel_reject";
      note = `Re-Submitted oleh ${by} - kembali pending.`;
    } else {
      return { ok: false, error: "Aksi tidak diizinkan." };
    }
  } else if (actor.role === "superadmin") {
    actorLabel = "Super Admin";
    if (action === "superadmin_approve") {
      if (r.status !== "pending_hrd" && r.status !== "pending_finance")
        return { ok: false, error: "Pengajuan ini tidak berada di Pending List." };
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = "superadmin_approve";
      if (r.status === "pending_finance" && r.kategori === "Budgeting") {
        if (!opts.bukti) {
          return {
            ok: false,
            error:
              "Pengajuan Budgeting tahap Finance harus lewat menu Approval HRD/Finance agar Bukti Transfer ikut diunggah.",
          };
        }
        newStatus = "pending_proof";
        transfer = { file: opts.bukti, actorLabel: "Super Admin" };
        note = "Di-approve Super Admin - bukti transfer diunggah, menunggu bukti pengeluaran user.";
      } else {
        newStatus = r.status === "pending_hrd" ? "pending_finance" : "approved_finance";
        note =
          newStatus === "pending_finance"
            ? "Di-approve Super Admin - lanjut ke approval Finance."
            : "Di-approve Super Admin - menunggu Upload Bukti Transfer.";
      }
    } else if (action === "superadmin_reject") {
      if (r.status !== "pending_hrd" && r.status !== "pending_finance")
        return { ok: false, error: "Pengajuan ini tidak berada di Pending List." };
      newStatus = "rejected";
      rejectedBy = "Super Admin";
      entryAction = "reject";
      eventAksi = "superadmin_reject";
      note = "Ditolak Super Admin.";
    } else if (action === "resubmit") {
      if (r.status !== "rejected" || r.rejected_by !== "Super Admin")
        return { ok: false, error: "Hanya pengajuan yang ditolak Super Admin yang dapat di-re-submit." };
      newStatus = "pending_hrd";
      rejectedBy = null;
      entryAction = "resubmit";
      eventAksi = "resubmit";
      note = "Re-Submitted oleh Super Admin - kembali pending.";
    } else {
      return { ok: false, error: "Aksi tidak diizinkan." };
    }
  } else {
    return { ok: false, error: "Aksi tidak diizinkan." };
  }

  const nextHistory: DecisionEntry[] = [
    ...history,
    { actor: actorLabel, action: entryAction, by: actor.nama, at, actorId: actor.id },
  ];

  try {
    await withTransaction(async (client) => {
      let transferFileId: string | null = null;
      if (transfer) {
        transferFileId = await storeFile(client, actor.id, transfer.file);
      }
      if (transfer && transferFileId) {
        await client.query(
          `update requests set status = $1, rejected_by = $2, decision_history = $3::jsonb,
                               bukti_transfer_file_id = $4, bukti_transfer_nama = $5, bukti_transfer_at = $6,
                               bukti_transfer_by = $7, bukti_transfer_actor = $8, bukti_transfer_actor_id = $9,
                               updated_at = now()
           where id = $10`,
          [
            newStatus,
            rejectedBy,
            JSON.stringify(nextHistory),
            transferFileId,
            transfer!.file.name,
            at,
            actor.nama,
            transfer!.actorLabel,
            actor.id,
            requestId,
          ],
        );
      } else {
        await client.query(
          `update requests set status = $1, rejected_by = $2, decision_history = $3::jsonb, updated_at = now()
           where id = $4`,
          [newStatus, rejectedBy, JSON.stringify(nextHistory), requestId],
        );
      }
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, $4, $5)`,
        [requestId, actor.id, actor.role, eventAksi, transfer ? `${note} [bukti: ${transfer.file.name}]` : note],
      );
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan aksi." };
  }

  await regeneratePdf(requestId);
  await pushStatus({
    username: r.owner_username,
    requestId,
    nomor: r.nomor_form,
    status: newStatus,
    note: `${r.nomor_form}: ${note}`,
  });
  return { ok: true, status: newStatus, nomor: r.nomor_form, username: r.owner_username };
}

/**
 * Reimburse: HRD/Finance mengupload Bukti Transfer setelah approval Finance.
 * File masuk halaman berikutnya di PDF + watermark PAID, status menjadi Selesai (done).
 */
export async function uploadTransferProof(
  requestId: string,
  actor: AppUser,
  opts: { file: UploadedFile; at?: string | null },
): Promise<{ ok: true; status: Status; nomor: string } | { ok: false; error: string }> {
  if (actor.role !== "hrd" && actor.role !== "finance" && actor.role !== "hrd_finance") {
    return { ok: false, error: "Hanya HRD atau Finance yang dapat mengupload Bukti Transfer." };
  }
  const rows = await query<{
    id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
    bukti_transfer_file_id: string | null;
  }>(`select id, owner_username, nomor_form, kategori, status, bukti_transfer_file_id from requests where id = $1`, [
    requestId,
  ]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.kategori !== "Reimburse") {
    return { ok: false, error: "Untuk Budgeting, Bukti Transfer diunggah bersamaan dengan Approval." };
  }
  if (r.status !== "approved_finance" && r.status !== "done") {
    return { ok: false, error: "Pengajuan ini belum disetujui HRD dan Finance." };
  }
  const at = resolveLocalAt(opts.at);
  const actorLabel: RejectedBy = actor.role === "hrd" ? "HRD" : "Finance";
  const oldFileId = r.bukti_transfer_file_id;
  try {
    let newFileId = "";
    await withTransaction(async (client) => {
      newFileId = await storeFile(client, actor.id, opts.file);
      await client.query(
        `update requests set status = 'done', bukti_transfer_file_id = $1, bukti_transfer_nama = $2,
                             bukti_transfer_at = $3, bukti_transfer_by = $4, bukti_transfer_actor = $5,
                             bukti_transfer_actor_id = $6, updated_at = now()
         where id = $7`,
        [newFileId, opts.file.name, at, actor.nama, actorLabel, actor.id, requestId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'upload_bukti', $4)`,
        [requestId, actor.id, actor.role, `Bukti transfer diunggah oleh ${actor.nama} (${opts.file.name}) - Selesai.`],
      );
      if (oldFileId && oldFileId !== newFileId) {
        await client.query(`delete from files where id::text = $1`, [oldFileId]);
      }
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: r.owner_username,
      requestId,
      nomor: r.nomor_form,
      status: "done",
      note: `${r.nomor_form}: Bukti transfer diunggah - Selesai.`,
    });
    return { ok: true, status: "done", nomor: r.nomor_form };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan bukti transfer." };
  }
}

/**
 * Budgeting: user mengupload bukti pengeluaran (mengisi kolom Bukti di halaman 1).
 * Setelah semua bukti terupload, watermark PROOF REQUIRED hilang otomatis.
 */
export async function uploadBudgetProofByOwner(
  requestId: string,
  actor: AppUser,
  files: (UploadedFile | null)[],
): Promise<{ ok: true; status: Status; nomor: string } | { ok: false; error: string }> {
  const rows = await query<{
    id: string;
    owner_id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
  }>(`select id, owner_id, owner_username, nomor_form, kategori, status from requests where id = $1`, [requestId]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.owner_id !== actor.id) return { ok: false, error: "Hanya pemilik pengajuan yang dapat mengupload bukti." };
  if (r.kategori !== "Budgeting") return { ok: false, error: "Upload bukti ini khusus pengajuan Budgeting." };
  if (r.status !== "pending_proof" && r.status !== "proof_uploaded") {
    return { ok: false, error: "Pengajuan ini tidak sedang menunggu bukti pengeluaran." };
  }
  const items = await query<{ id: string; urutan: number; bukti_file_id: string | null }>(
    `select id, urutan, bukti_file_id from request_items where request_id = $1 order by urutan asc`,
    [requestId],
  );
  if (items.length === 0) return { ok: false, error: "Tidak ada baris rencana pengeluaran." };
  for (let i = 0; i < items.length; i++) {
    if (!files[i]) return { ok: false, error: `Bukti baris ${i + 1} wajib diupload (JPG/JPEG/PNG/PDF).` };
  }
  try {
    await withTransaction(async (client) => {
      for (let i = 0; i < items.length; i++) {
        const f = files[i]!;
        const newId = await storeFile(client, actor.id, f);
        await client.query(`update request_items set bukti_file_id = $1, bukti_nama = $2 where id = $3`, [
          newId,
          f.name,
          items[i].id,
        ]);
        if (items[i].bukti_file_id && items[i].bukti_file_id !== newId) {
          await client.query(`delete from files where id::text = $1`, [items[i].bukti_file_id]);
        }
      }
      await client.query(
        `update requests set status = 'proof_uploaded', proof_reject_reason = null, proof_reject_by = null,
                             proof_reject_at = null, updated_at = now() where id = $1`,
        [requestId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'upload_bukti', $4)`,
        [requestId, actor.id, actor.role, `User mengupload bukti pengeluaran Budgeting (${items.length} baris).`],
      );
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: r.owner_username,
      requestId,
      nomor: r.nomor_form,
      status: "proof_uploaded",
      note: `${r.nomor_form}: Bukti pengeluaran diunggah - menunggu Proof Confirmed.`,
    });
    return { ok: true, status: "proof_uploaded", nomor: r.nomor_form };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan bukti pengeluaran." };
  }
}

// ---------------------------------------------------------------------------
// Budgeting: kelola bukti pengeluaran per baris (banyak file / alasan), tambah baris,
// Submit, dan Reimburse Form.
// ---------------------------------------------------------------------------
async function budgetProofContext(
  requestId: string,
  actor: AppUser,
  opts: { allowUploaded?: boolean } = {},
): Promise<
  | {
      ok: true;
      id: string;
      owner_username: string;
      nomor_form: string;
      total_nominal: number;
      total_awal: number;
    }
  | { ok: false; error: string }
> {
  const rows = await query<{
    id: string;
    owner_id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
    total_nominal: string | number;
    total_awal: string | number | null;
  }>(
    `select id, owner_id, owner_username, nomor_form, kategori, status, total_nominal, total_awal from requests where id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.owner_id !== actor.id) return { ok: false, error: "Hanya pemilik pengajuan yang dapat mengubah bukti pengeluaran." };
  if (r.kategori !== "Budgeting") return { ok: false, error: "Menu ini khusus pengajuan Budgeting." };
  const allowed = opts.allowUploaded ? ["pending_proof", "proof_uploaded"] : ["pending_proof"];
  if (!allowed.includes(r.status)) {
    return { ok: false, error: "Pengajuan ini tidak sedang dalam proses upload bukti pengeluaran." };
  }
  return {
    ok: true,
    id: r.id,
    owner_username: r.owner_username,
    nomor_form: r.nomor_form,
    total_nominal: Number(r.total_nominal),
    total_awal: Number(r.total_awal ?? r.total_nominal),
  };
}

/** Tambah 1 atau lebih file bukti pada satu baris Rencana Pengeluaran. */
export async function uploadBudgetProofFiles(
  requestId: string,
  actor: AppUser,
  itemId: string,
  files: UploadedFile[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor);
  if (!ctx.ok) return ctx;
  if (files.length === 0) return { ok: false, error: "Pilih minimal 1 file bukti." };
  const itemRows = await query<{ id: string }>(
    `select id from request_items where id = $1 and request_id = $2`,
    [itemId, requestId],
  );
  if (!itemRows[0]) return { ok: false, error: "Baris pengeluaran tidak ditemukan." };
  try {
    await withTransaction(async (client) => {
      const order = await client.query<{ n: string | null }>(
        `select max(urutan)::text as n from request_item_bukti where item_id = $1`,
        [itemId],
      );
      let urutan = Number(order.rows[0]?.n ?? 0);
      for (const f of files) {
        const fileId = await storeFile(client, actor.id, f);
        urutan += 1;
        await client.query(
          `insert into request_item_bukti (item_id, file_id, nama, urutan) values ($1, $2, $3, $4)`,
          [itemId, fileId, f.name, urutan],
        );
      }
      await client.query(
        `update request_items set bukti_alasan = null, bukti_nama = coalesce(bukti_nama, $1) where id = $2`,
        [files[0].name, itemId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'upload_bukti', $4)`,
        [requestId, actor.id, actor.role, `User mengupload ${files.length} bukti pengeluaran pada baris ${itemId}.`],
      );
    });
    await regeneratePdf(requestId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan bukti pengeluaran." };
  }
}

/** Hapus satu file bukti pada baris (file di database juga dihapus bersih). */
export async function deleteBudgetProofFile(
  requestId: string,
  actor: AppUser,
  itemId: string,
  proofId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor);
  if (!ctx.ok) return ctx;
  const itemRows = await query<{ id: string; bukti_file_id: string | null }>(
    `select id, bukti_file_id from request_items where id = $1 and request_id = $2`,
    [itemId, requestId],
  );
  const item = itemRows[0];
  if (!item) return { ok: false, error: "Baris pengeluaran tidak ditemukan." };
  try {
    await withTransaction(async (client) => {
      let fileId: string | null = null;
      if (proofId.startsWith("legacy:")) {
        fileId = proofId.slice("legacy:".length);
        await client.query(
          `update request_items set bukti_file_id = null, bukti_nama = null where id = $1 and bukti_file_id = $2`,
          [itemId, fileId],
        );
      } else {
        const p = await client.query<{ file_id: string }>(
          `delete from request_item_bukti where id = $1 and item_id = $2 returning file_id`,
          [proofId, itemId],
        );
        fileId = p.rows[0]?.file_id ?? null;
      }
      if (fileId) {
        await client.query(`delete from files where id::text = $1`, [fileId]);
      }
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'edit', $4)`,
        [requestId, actor.id, actor.role, `User menghapus 1 file bukti pengeluaran pada baris ${itemId}.`],
      );
    });
    await regeneratePdf(requestId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menghapus bukti pengeluaran." };
  }
}

/** Isi alasan bila baris tidak memiliki bukti pengeluaran. */
export async function setBudgetProofAlasan(
  requestId: string,
  actor: AppUser,
  itemId: string,
  alasan: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor);
  if (!ctx.ok) return ctx;
  const clean = alasan.trim();
  if (clean.length > 500) return { ok: false, error: "Alasan maksimal 500 karakter." };
  const itemRows = await query<{ id: string }>(
    `select id from request_items where id = $1 and request_id = $2`,
    [itemId, requestId],
  );
  if (!itemRows[0]) return { ok: false, error: "Baris pengeluaran tidak ditemukan." };
  try {
    await withTransaction(async (client) => {
      await client.query(`update request_items set bukti_alasan = $1 where id = $2`, [clean || null, itemId]);
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'edit', $4)`,
        [requestId, actor.id, actor.role, clean ? `Alasan tanpa bukti: ${clean}` : "Alasan tanpa bukti dihapus."],
      );
    });
    await regeneratePdf(requestId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan alasan." };
  }
}

/** Tambah baris Rencana Pengeluaran baru (Jenis, Deskripsi, Qty, Nominal). */
export async function addBudgetProofItem(
  requestId: string,
  actor: AppUser,
  input: { tanggal?: string | null; jenis: string; deskripsi: string; qty: number; satuan: number },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor);
  if (!ctx.ok) return ctx;
  const jenis = (input.jenis || "").trim();
  const deskripsi = (input.deskripsi || "").trim();
  const qty = Math.round(Number(input.qty));
  const satuan = Math.round(Number(input.satuan));
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(input.tanggal || "")) ? String(input.tanggal) : todayWib();
  if (!jenis) return { ok: false, error: "Jenis Pengeluaran wajib diisi." };
  if (!deskripsi) return { ok: false, error: "Deskripsi wajib diisi." };
  if (!Number.isFinite(qty) || qty < 1) return { ok: false, error: "Qty minimal 1." };
  if (!Number.isFinite(satuan) || satuan < 1) return { ok: false, error: "Nominal harus lebih dari 0." };
  const count = await query<{ n: string }>(
    `select count(*)::text as n from request_items where request_id = $1`,
    [requestId],
  );
  if (Number(count[0]?.n ?? 0) >= 10) return { ok: false, error: "Maksimal 10 baris pengeluaran sesuai Form Master." };
  const nominal = qty * satuan;
  try {
    await withTransaction(async (client) => {
      const maxRow = await client.query<{ m: string | null }>(
        `select max(urutan)::text as m from request_items where request_id = $1`,
        [requestId],
      );
      const urutan = Number(maxRow.rows[0]?.m ?? 0) + 1;
      await client.query(
        `insert into request_items (request_id, urutan, tanggal, jenis, deskripsi, qty, harga_satuan, nominal)
         values ($1, $2, $3::date, $4, $5, $6, $7, $8)`,
        [requestId, urutan, tanggal, jenis, deskripsi, qty, satuan, nominal],
      );
      await client.query(
        `update requests set total_nominal = (select coalesce(sum(nominal), 0) from request_items where request_id = $1),
                             updated_at = now() where id = $1`,
        [requestId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'edit', $4)`,
        [requestId, actor.id, actor.role, `User menambah baris pengeluaran: ${jenis} - ${deskripsi} (${nominal}).`],
      );
    });
    await regeneratePdf(requestId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menambah baris pengeluaran." };
  }
}

/**
 * User klik Submit di View PDF: seluruh baris wajib punya bukti atau alasan.
 * Status menjadi proof_uploaded (menunggu Valid / Not Valid dari HRD/Finance).
 */
export async function submitBudgetProofByOwner(
  requestId: string,
  actor: AppUser,
): Promise<{ ok: true; status: Status; nomor: string } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor);
  if (!ctx.ok) return ctx;
  const items = await query<{
    urutan: number;
    bukti_file_id: string | null;
    bukti_alasan: string | null;
    proofs: string;
  }>(
    `select i.urutan, i.bukti_file_id, i.bukti_alasan,
            (select count(*)::text from request_item_bukti b where b.item_id = i.id) as proofs
     from request_items i where i.request_id = $1 order by i.urutan asc`,
    [requestId],
  );
  if (items.length === 0) return { ok: false, error: "Tidak ada baris rencana pengeluaran." };
  for (let i = 0; i < items.length; i++) {
    const hasProof = Boolean(items[i].bukti_file_id) || Number(items[i].proofs) > 0;
    const hasReason = Boolean(items[i].bukti_alasan?.trim());
    if (!hasProof && !hasReason) {
      return { ok: false, error: `Baris ${i + 1}: upload bukti pengeluaran atau tulis alasan tanpa bukti.` };
    }
  }
  try {
    await withTransaction(async (client) => {
      await client.query(
        `update requests set status = 'proof_uploaded', proof_reject_reason = null, proof_reject_by = null,
                             proof_reject_at = null, updated_at = now() where id = $1`,
        [requestId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'upload_bukti', $4)`,
        [requestId, actor.id, actor.role, `User Submit bukti pengeluaran (${items.length} baris).`],
      );
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: ctx.owner_username,
      requestId,
      nomor: ctx.nomor_form,
      status: "proof_uploaded",
      note: `${ctx.nomor_form}: Bukti pengeluaran di-Submit - menunggu Proof Confirmed.`,
    });
    return { ok: true, status: "proof_uploaded", nomor: ctx.nomor_form };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal Submit bukti pengeluaran." };
  }
}

/**
 * Reimburse Form: bila total pengajuan sekarang lebih besar dari total pengajuan sebelumnya,
 * user memilih baris untuk di-Reimburse. Dibuat form Reimburse baru, Pengajuan Budgeting selesai.
 */
export async function reimburseBudgetProofRows(
  requestId: string,
  actor: AppUser,
  itemIds: string[],
): Promise<{ ok: true; nomor: string; reimburseId: string } | { ok: false; error: string }> {
  const ctx = await budgetProofContext(requestId, actor, { allowUploaded: true });
  if (!ctx.ok) return ctx;
  if (ctx.total_nominal <= ctx.total_awal) {
    return { ok: false, error: "Total Pengajuan tidak lebih besar dari Total Pengajuan sebelumnya." };
  }
  const wanted = Array.from(new Set(itemIds.filter(Boolean)));
  if (wanted.length === 0) return { ok: false, error: "Pilih minimal 1 baris untuk di-Reimburse." };
  const rows = await query<{
    id: string;
    urutan: number;
    tanggal: string;
    jenis: string;
    deskripsi: string;
    qty: number;
    harga_satuan: string | number;
    nominal: string | number;
    bukti_file_id: string | null;
    bukti_nama: string | null;
    reimburse_nomor: string | null;
  }>(
    `select id, urutan, to_char(tanggal, 'YYYY-MM-DD') as tanggal, jenis, deskripsi, qty,
            harga_satuan, nominal, bukti_file_id, bukti_nama, reimburse_nomor
     from request_items where request_id = $1 and id = any($2::uuid[]) order by urutan asc`,
    [requestId, wanted],
  );
  if (rows.length === 0) return { ok: false, error: "Baris yang dipilih tidak ditemukan." };
  if (rows.some((it) => it.reimburse_nomor)) return { ok: false, error: "Baris yang dipilih sudah diproses Reimburse." };
  const src = await query<{
    owner_id: string;
    owner_username: string;
    nama: string;
    divisi: string;
    nik: string | null;
    keperluan: string;
  }>(
    `select owner_id, owner_username, nama, divisi, nik, keperluan from requests where id = $1`,
    [requestId],
  );
  const owner = src[0];
  if (!owner) return { ok: false, error: "Pengajuan tidak ditemukan." };
  const today = todayWib();
  const total = rows.reduce((sum, it) => sum + Number(it.nominal), 0);
  try {
    const created = await withTransaction(async (client) => {
      const counter = await client.query<{ n: number }>(`select next_request_number('Reimburse', $1::date) as n`, [today]);
      const nomor = formatNomor(Number(counter.rows[0].n), "Reimburse", today);
      const ins = await client.query<{ id: string }>(
        `insert into requests (nomor_form, kategori, owner_id, owner_username, nama, divisi, nik, keperluan,
                               tanggal_pengajuan, submitted_at, total_nominal, total_awal, status)
         values ($1, 'Reimburse', $2, $3, $4, $5, $6, $7, $8::date, $9, $10, $10, 'pending_hrd')
         returning id`,
        [
          nomor,
          owner.owner_id,
          owner.owner_username,
          owner.nama,
          owner.divisi,
          owner.nik,
          owner.keperluan,
          today,
          serverLocalNowWib(),
          total,
        ],
      );
      const reimburseId = ins.rows[0].id;
      const proofRows = await client.query<{ item_id: string; file_id: string; nama: string }>(
        `select item_id, file_id, nama from request_item_bukti where item_id = any($1::uuid[]) order by urutan asc`,
        [wanted],
      );
      const firstProof = new Map<string, { fileId: string; nama: string }>();
      for (const p of proofRows.rows) {
        if (!firstProof.has(p.item_id)) firstProof.set(p.item_id, { fileId: p.file_id, nama: p.nama });
      }
      let urutan = 0;
      for (const it of rows) {
        urutan += 1;
        const proof = firstProof.get(it.id) ?? (it.bukti_file_id ? { fileId: it.bukti_file_id, nama: it.bukti_nama || "Bukti" } : null);
        await client.query(
          `insert into request_items (request_id, urutan, tanggal, jenis, deskripsi, qty, harga_satuan, nominal, bukti_file_id, bukti_nama)
           values ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10)`,
          [
            reimburseId,
            urutan,
            it.tanggal,
            it.jenis,
            it.deskripsi,
            it.qty,
            Number(it.harga_satuan),
            Number(it.nominal),
            proof?.fileId ?? null,
            proof?.nama ?? null,
          ],
        );
      }
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'submit', $4)`,
        [reimburseId, actor.id, actor.role, `Reimburse dari Pengajuan Budgeting ${ctx.nomor_form}`],
      );
      await client.query(`update request_items set reimburse_nomor = $1 where id = any($2::uuid[])`, [nomor, wanted]);
      await client.query(`update requests set status = 'done', updated_at = now() where id = $1`, [requestId]);
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'edit', $4)`,
        [requestId, actor.id, actor.role, `Proses Reimbuse ${nomor} - Pengajuan Budgeting selesai.`],
      );
      return { nomor, reimburseId };
    });
    await regeneratePdf(requestId);
    await regeneratePdf(created.reimburseId);
    await pushStatus({
      username: ctx.owner_username,
      requestId,
      nomor: ctx.nomor_form,
      status: "done",
      note: `${ctx.nomor_form}: Proses Reimbuse ${created.nomor} - selesai.`,
    });
    await pushStatus({
      username: ctx.owner_username,
      requestId: created.reimburseId,
      nomor: created.nomor,
      status: "pending_hrd",
      note: `Reimburse baru ${created.nomor} menunggu approval HRD.`,
    });
    return { ok: true, nomor: created.nomor, reimburseId: created.reimburseId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal membuat Reimburse Form." };
  }
}

/** Budgeting: HRD/Finance klik Valid (Proof Confirmed) -> Selesai (done). */
export async function confirmBudgetProof(
  requestId: string,
  actor: AppUser,
  opts: { at?: string | null } = {},
): Promise<{ ok: true; status: Status; nomor: string } | { ok: false; error: string }> {
  if (actor.role !== "hrd" && actor.role !== "finance" && actor.role !== "hrd_finance") {
    return { ok: false, error: "Hanya HRD atau Finance yang dapat mengonfirmasi bukti." };
  }
  const rows = await query<{
    id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
  }>(`select id, owner_username, nomor_form, kategori, status from requests where id = $1`, [requestId]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.kategori !== "Budgeting") return { ok: false, error: "Proof Confirmed khusus pengajuan Budgeting." };
  if (r.status === "done") return { ok: false, error: "Pengajuan ini sudah Selesai." };
  if (r.status !== "proof_uploaded") {
    return { ok: false, error: "User belum mengupload bukti pengeluaran untuk pengajuan ini." };
  }
  const at = resolveLocalAt(opts.at);
  try {
    await withTransaction(async (client) => {
      await client.query(`update requests set status = 'done', updated_at = now() where id = $1`, [requestId]);
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'confirm_proof', $4)`,
        [requestId, actor.id, actor.role, `Proof Confirmed oleh ${actor.nama} pada ${at} - Selesai.`],
      );
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: r.owner_username,
      requestId,
      nomor: r.nomor_form,
      status: "done",
      note: `${r.nomor_form}: Proof Confirmed - Selesai.`,
    });
    return { ok: true, status: "done", nomor: r.nomor_form };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal mengonfirmasi bukti." };
  }
}

/**
 * Budgeting: HRD/Finance klik Not Valid pada PDF -> pengajuan dikembalikan ke user (pending_proof)
 * dengan alasan wajib. Bukti yang tidak sesuai dihapus agar user mengupload bukti baru.
 */
export async function rejectBudgetProof(
  requestId: string,
  actor: AppUser,
  opts: { reason?: string | null; at?: string | null } = {},
): Promise<{ ok: true; status: Status; nomor: string } | { ok: false; error: string }> {
  if (actor.role !== "hrd" && actor.role !== "finance" && actor.role !== "hrd_finance") {
    return { ok: false, error: "Hanya HRD atau Finance yang dapat menilai bukti." };
  }
  const reason = (opts.reason ?? "").trim();
  if (!reason) return { ok: false, error: "Alasan Not Valid wajib diisi." };
  const rows = await query<{
    id: string;
    owner_username: string;
    nomor_form: string;
    kategori: Kategori;
    status: Status;
  }>(`select id, owner_username, nomor_form, kategori, status from requests where id = $1`, [requestId]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.kategori !== "Budgeting") return { ok: false, error: "Not Valid ini khusus pengajuan Budgeting." };
  if (r.status === "pending_proof") {
    return { ok: false, error: "User belum mengupload bukti pengeluaran untuk pengajuan ini." };
  }
  if (r.status === "done") return { ok: false, error: "Pengajuan ini sudah Selesai." };
  if (r.status !== "proof_uploaded") {
    return { ok: false, error: "Not Valid hanya untuk pengajuan Budgeting yang buktinya sudah diupload user." };
  }
  const actorLabel = actor.role === "hrd" ? "HRD" : actor.role === "finance" ? "Finance" : "HRD & Finance";
  const at = resolveLocalAt(opts.at);
  try {
    await withTransaction(async (client) => {
      const old = await client.query<{ bukti_file_id: string | null }>(
        `select bukti_file_id from request_items where request_id = $1`,
        [requestId],
      );
      const oldFiles = old.rows.map((x) => x.bukti_file_id).filter((x): x is string => Boolean(x));
      const extra = await client.query<{ file_id: string }>(
        `select b.file_id from request_item_bukti b
         join request_items i on i.id = b.item_id
         where i.request_id = $1`,
        [requestId],
      );
      const allOld = Array.from(new Set([...oldFiles, ...extra.rows.map((x) => x.file_id)]));
      if (allOld.length > 0) {
        await client.query(`delete from files where id::text = any($1::text[])`, [allOld]);
      }
      await client.query(
        `delete from request_item_bukti where item_id in (select id from request_items where request_id = $1)`,
        [requestId],
      );
      await client.query(
        `update request_items set bukti_file_id = null, bukti_nama = null where request_id = $1`,
        [requestId],
      );
      await client.query(
        `update requests set status = 'pending_proof', proof_reject_reason = $1, proof_reject_by = $2,
                             proof_reject_at = $3, updated_at = now() where id = $4`,
        [reason, actorLabel, at, requestId],
      );
      await client.query(
        `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, 'reject_proof', $4)`,
        [requestId, actor.id, actor.role, `Not Valid oleh ${actor.nama} (${actorLabel}): ${reason}`],
      );
    });
    await regeneratePdf(requestId);
    await pushStatus({
      username: r.owner_username,
      requestId,
      nomor: r.nomor_form,
      status: "pending_proof",
      note: `${r.nomor_form}: Pengajuan dikembalikan (Not Valid) oleh ${actorLabel}: ${reason}`,
    });
    return { ok: true, status: "pending_proof", nomor: r.nomor_form };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menyimpan alasan Not Valid." };
  }
}

/** Hapus akun beserta seluruh datanya (khusus Super Admin). */
export async function deleteUserData(userId: string): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(`update request_events set actor_id = null where actor_id = $1`, [userId]);
    await client.query(`delete from files where owner_id = $1`, [userId]);
    await client.query(`delete from requests where owner_id = $1`, [userId]);
    await client.query(`delete from users where id = $1`, [userId]);
  });
}

export { localIsoNow };
