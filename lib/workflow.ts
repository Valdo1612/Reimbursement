import "server-only";
import type { PoolClient } from "pg";
import { query, withTransaction } from "./db";
import { formatNomor, pdfFileName, todayWib } from "./format";
import { generateRequestPdf } from "./pdf";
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

async function regeneratePdf(requestId: string): Promise<void> {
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
    tanggal_pengeluaran: string | null;
    total_nominal: string | number;
    status: Status;
    rejected_by: RejectedBy | null;
    pdf_file_id: string | null;
    decision_history: DecisionEntry[] | null;
  }>(
    `select id, nomor_form, kategori, owner_id, nama, divisi, nik, keperluan,
            to_char(tanggal_pengajuan, 'YYYY-MM-DD') as tanggal_pengajuan,
            to_char(tanggal_pengeluaran, 'YYYY-MM-DD') as tanggal_pengeluaran,
            total_nominal, status, rejected_by, pdf_file_id, decision_history
     from requests where id = $1`,
    [requestId],
  );
  const r = rows[0];
  if (!r) return;

  const items = await query<{
    urutan: number;
    tanggal: string;
    jenis: string;
    deskripsi: string;
    qty: number;
    nominal: string | number;
    bukti_nama: string | null;
  }>(
    `select urutan, to_char(tanggal, 'YYYY-MM-DD') as tanggal, jenis, deskripsi, qty, nominal, bukti_nama
     from request_items where request_id = $1 order by urutan asc`,
    [requestId],
  );

  const history: DecisionEntry[] = Array.isArray(r.decision_history) ? r.decision_history : [];
  const actorIds = Array.from(
    new Set(history.map((h) => h.actorId).filter((x): x is string => Boolean(x))),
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

  const last = history[history.length - 1];
  const watermark =
    r.status === "rejected" ? "rejected" : last?.action === "resubmit" ? "resubmitted" : null;

  const bytes = await generateRequestPdf({
    nomor: r.nomor_form,
    kategori: r.kategori,
    nama: r.nama,
    divisi: r.divisi,
    keperluan: r.keperluan,
    nik: r.nik,
    tanggalPengajuan: r.tanggal_pengajuan,
    tanggalPengeluaran: r.tanggal_pengeluaran,
    items: items.map((it) => ({
      tanggal: it.tanggal,
      jenis: it.jenis,
      deskripsi: it.deskripsi,
      qty: it.qty,
      nominal: Number(it.nominal),
      bukti: it.bukti_nama || "-",
    })),
    total: Number(r.total_nominal),
    history,
    signatures,
    watermark,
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
    items: ItemInput[];
  },
): Promise<{ ok: true; id: string; nomor: string; pdfFileId: string | null } | { ok: false; error: string }> {
  const today = todayWib();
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
      const req = await client.query<{ id: string }>(
        `insert into requests (nomor_form, kategori, owner_id, owner_username, nama, divisi, nik, keperluan,
                               tanggal_pengajuan, tanggal_pengeluaran, total_nominal, status)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::date, $11, 'pending_hrd')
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
          input.tanggalPengeluaran || null,
          total,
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
    items: ItemInput[];
  },
): Promise<{ ok: true; nomor: string; pdfFileId: string | null } | { ok: false; error: string }> {
  const rows = await query<{
    id: string;
    owner_id: string;
    status: Status;
    nomor_form: string;
    pdf_file_id: string | null;
  }>(`select id, owner_id, status, nomor_form, pdf_file_id from requests where id = $1`, [requestId]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  if (r.owner_id !== actor.id) return { ok: false, error: "Anda hanya dapat mengedit pengajuan sendiri." };
  if (!["pending_hrd", "pending_finance", "rejected"].includes(r.status)) {
    return { ok: false, error: "Pengajuan yang sudah dibayar / selesai tidak dapat diedit." };
  }

  try {
    const wasRejected = r.status === "rejected";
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
        await client.query(`delete from files where id = any($1::uuid[])`, [deleteFiles]);
      }
      await client.query(`delete from request_items where request_id = $1`, [requestId]);
      const total = input.items.reduce((sum, it) => sum + it.nominal, 0);
      await client.query(
        `update requests set keperluan = $1, nik = $2, tanggal_pengeluaran = $3::date, total_nominal = $4,
                             status = $5, rejected_by = $6, decision_history = $7::jsonb, updated_at = now()
         where id = $8`,
        [
          input.keperluan,
          input.nik?.trim() || null,
          input.tanggalPengeluaran || null,
          total,
          wasRejected ? "pending_hrd" : r.status,
          wasRejected ? null : undefined,
          wasRejected ? "[]" : JSON.stringify(await getHistory(requestId)),
          requestId,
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

export async function applyAction(
  requestId: string,
  actor: AppUser,
  action: ActionKind,
): Promise<{ ok: true; status: Status; nomor: string; username: string } | { ok: false; error: string }> {
  const rows = await query<{
    id: string;
    owner_username: string;
    nomor_form: string;
    status: Status;
    rejected_by: RejectedBy | null;
    decision_history: DecisionEntry[] | null;
  }>(`select id, owner_username, nomor_form, status, rejected_by, decision_history from requests where id = $1`, [
    requestId,
  ]);
  const r = rows[0];
  if (!r) return { ok: false, error: "Pengajuan tidak ditemukan." };
  const history: DecisionEntry[] = Array.isArray(r.decision_history) ? r.decision_history : [];
  const at = new Date().toISOString();
  let newStatus: Status = r.status;
  let rejectedBy: RejectedBy | null = r.rejected_by;
  let actorLabel: DecisionEntry["actor"];
  let entryAction: DecisionEntry["action"];
  let eventAksi: string;
  let note = "";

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
      newStatus = "approved_finance";
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = "approve_finance";
      note = "Disetujui Finance - siap dibayar.";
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
      newStatus = hrdStage ? "pending_finance" : "approved_finance";
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = hrdStage ? "approve_hrd" : "approve_finance";
      note = hrdStage
        ? "Disetujui HRD - menunggu approval Finance."
        : "Disetujui Finance - siap dibayar.";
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
      newStatus = r.status === "pending_hrd" ? "pending_finance" : "approved_finance";
      rejectedBy = null;
      entryAction = "approve";
      eventAksi = "superadmin_approve";
      note =
        newStatus === "pending_finance"
          ? "Di-approve Super Admin - lanjut ke approval Finance."
          : "Di-approve Super Admin - siap dibayar.";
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
  await query(
    `update requests set status = $1, rejected_by = $2, decision_history = $3::jsonb, updated_at = now()
     where id = $4`,
    [newStatus, rejectedBy, JSON.stringify(nextHistory), requestId],
  );
  await query(
    `insert into request_events (request_id, actor_id, actor_role, aksi, catatan) values ($1, $2, $3, $4, $5)`,
    [requestId, actor.id, actor.role, eventAksi, note],
  );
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

/** Hapus akun beserta seluruh datanya (khusus Super Admin). */
export async function deleteUserData(userId: string): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(`update request_events set actor_id = null where actor_id = $1`, [userId]);
    await client.query(`delete from files where owner_id = $1`, [userId]);
    await client.query(`delete from requests where owner_id = $1`, [userId]);
    await client.query(`delete from users where id = $1`, [userId]);
  });
}
