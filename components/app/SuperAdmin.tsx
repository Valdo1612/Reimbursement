"use client";

import { useMemo, useState } from "react";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  FINANCE_DIVISION,
  HRD_DIVISION,
  MENUS_BY_ROLE,
  ROLES,
  roleLabel,
  type AppRequest,
  type Kategori,
  type Role,
} from "@/lib/types";
import {
  ApproveFlipButton,
  Avatar,
  ConfirmDialog,
  HiddenMoney,
  HoldButton,
  PressButton,
  SideDrawer,
  Toast,
} from "./Ui";

export type AccountRow = {
  id: string;
  nama: string;
  username: string;
  email: string;
  division: string;
  role: Role;
  phone: string | null;
  password: string | null;
  signatureFileId: string | null;
  signatureName: string | null;
  financeSameAsHRD: boolean | null;
  access: Record<string, boolean>;
  accessRequest: string | null;
};

type OwnerGroup = {
  ownerId: string;
  nama: string;
  username: string;
  divisi: string;
  phone: string | null;
  requests: AppRequest[];
};

function groupByOwner(requests: AppRequest[]): OwnerGroup[] {
  const map = new Map<string, OwnerGroup>();
  for (const r of requests) {
    const g = map.get(r.ownerId) ?? {
      ownerId: r.ownerId,
      nama: r.nama,
      username: r.ownerUsername,
      divisi: r.divisi,
      phone: r.ownerPhone,
      requests: [],
    };
    g.requests.push(r);
    map.set(r.ownerId, g);
  }
  return [...map.values()];
}

function StatusBreakdown({ requests }: { requests: AppRequest[] }) {
  return (
    <div className="space-y-1.5">
      {(["Reimburse", "Budgeting"] as Kategori[]).map((k) => {
        const list = requests.filter((r) => r.kategori === k);
        if (list.length === 0) return null;
        const pending = list.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance").length;
        const approved = list.filter((r) => r.status === "approved_finance").length;
        const done = list.filter((r) => r.status === "done").length;
        const rejected = list.filter((r) => r.status === "rejected").length;
        return (
          <div key={k}>
            <p className="text-[11px] font-semibold">
              {k} <span className="soft">· {list.length} pengajuan</span>
            </p>
            <p className="text-[10.5px] soft">
              Pending {pending} · Approval {approved} · Selesai {done} · Tolak {rejected}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default function SuperAdmin({
  panel,
  requests,
  users,
  divisions,
  onRefresh,
}: {
  panel: "home" | "account" | "request" | "pending";
  requests: AppRequest[];
  users: AccountRow[];
  divisions: string[];
  onRefresh: () => Promise<void> | void;
}) {
  if (panel === "home") return <HomePanel requests={requests} />;
  if (panel === "account") return <AccountPanel users={users} divisions={divisions} onRefresh={onRefresh} />;
  if (panel === "pending") return <PendingPanel requests={requests} onRefresh={onRefresh} />;
  return <RequestListPanel requests={requests} onRefresh={onRefresh} />;
}

// ---------------------------------------------------------------------------
// 1a) Home
// ---------------------------------------------------------------------------

function HomePanel({ requests }: { requests: AppRequest[] }) {
  const pending = (r: AppRequest) => r.status === "pending_hrd" || r.status === "pending_finance";
  const reimburse = requests.filter((r) => r.kategori === "Reimburse");
  const budgeting = requests.filter((r) => r.kategori === "Budgeting");
  const cards = [
    { label: "Reimburse Request List", value: reimburse.length, hint: "Seluruh pengajuan Reimburse dari semua user" },
    { label: "Budgeting Request List", value: budgeting.length, hint: "Seluruh pengajuan Budgeting dari semua user" },
    { label: "Reimburse Pending List", value: reimburse.filter(pending).length, hint: "Belum di-approve HRD maupun Finance" },
    { label: "Budgeting Pending List", value: budgeting.filter(pending).length, hint: "Belum di-approve HRD maupun Finance" },
    { label: "Reimburse Approval List", value: reimburse.filter((r) => r.status === "approved_finance").length, hint: "Sudah di-approve HRD & Finance" },
    { label: "Budgeting Approval List", value: budgeting.filter((r) => r.status === "approved_finance").length, hint: "Sudah di-approve HRD & Finance" },
    { label: "Reimburse Finished List", value: reimburse.filter((r) => r.status === "done").length, hint: "Approve + bukti transfer sudah diunggah" },
    { label: "Budgeting Finished List", value: budgeting.filter((r) => r.status === "done").length, hint: "Approve + bukti transfer sudah diunggah" },
  ];
  const totalAll = reimburse.length + budgeting.length;
  const totalPending = requests.filter(pending).length;
  const totalApproval = requests.filter((r) => r.status === "approved_finance").length;
  const totalDone = requests.filter((r) => r.status === "done").length;

  return (
    <>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((s) => (
          <div key={s.label} className="panel card-hover relative overflow-hidden p-5">
            <p className="text-xs leading-snug font-medium muted">{s.label}</p>
            <p className="mt-3 font-display text-4xl font-bold tx-gold">{s.value}</p>
            <p className="mt-1.5 text-[11px] soft">{s.hint}</p>
          </div>
        ))}
      </div>
      <p className="panel mt-5 px-4 py-3 text-center text-xs tx-gold">
        Reimburse &amp; Budgeting ({reimburse.length} + {budgeting.length} = {totalAll}) = Pending ({totalPending}) +
        Approval ({totalApproval}) + Finished ({totalDone}) — angka diperbarui otomatis setiap status berubah.
        {requests.filter((r) => r.status === "rejected").length > 0
          ? ` Ditolak: ${requests.filter((r) => r.status === "rejected").length}.`
          : ""}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2a) Account
// ---------------------------------------------------------------------------

function AccountPanel({
  users,
  divisions,
  onRefresh,
}: {
  users: AccountRow[];
  divisions: string[];
  onRefresh: () => Promise<void> | void;
}) {
  const [qNama, setQNama] = useState("");
  const [qUser, setQUser] = useState("");
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newDivision, setNewDivision] = useState("");
  const [patchBusyId, setPatchBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const n = qNama.trim().toLowerCase();
    const u = qUser.trim().toLowerCase();
    return users.filter(
      (x) => (!n || x.nama.toLowerCase().includes(n)) && (!u || x.username.toLowerCase().includes(u)),
    );
  }, [users, qNama, qUser]);

  const nonAdminUsers = users.filter((u) => u.role !== "superadmin");

  async function resend(user: AccountRow) {
    setBusyId(user.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/users/${user.id}/resend`, { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      setMessage(
        res.ok
          ? { text: `Email dikirim ulang ke ${user.email} (username + password).`, tone: "ok" }
          : { text: data.error || "Gagal mengirim ulang email.", tone: "error" },
      );
    } catch {
      setMessage({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function removeUser(user: AccountRow) {
    setMessage(null);
    try {
      const res = await fetch(`/api/users/${user.id}`, { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMessage({ text: data.error || "Gagal menghapus akun.", tone: "error" });
        return;
      }
      setMessage({ text: `Akun ${user.nama} (@${user.username}) dan seluruh datanya sudah dihapus.`, tone: "ok" });
      await onRefresh();
    } catch {
      setMessage({ text: "Tidak dapat menghubungi server.", tone: "error" });
    }
  }

  async function addDivision() {
    const name = newDivision.trim();
    if (!name) return;
    const res = await fetch("/api/divisions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setMessage({ text: data.error || "Gagal menambah divisi.", tone: "error" });
      return;
    }
    setNewDivision("");
    setMessage({ text: `Divisi "${name}" ditambahkan dan langsung muncul di form Sign Up.`, tone: "ok" });
    await onRefresh();
  }

  async function removeDivision(name: string) {
    const res = await fetch(`/api/divisions?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setMessage({ text: data.error || "Gagal menghapus divisi.", tone: "error" });
      return;
    }
    setMessage({ text: `Divisi "${name}" dihapus.`, tone: "ok" });
    await onRefresh();
  }

  async function patchUser(id: string, body: Record<string, unknown>) {
    setMessage(null);
    setPatchBusyId(id);
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setMessage({ text: data.error || "Gagal mengubah akses.", tone: "error" });
        return;
      }
      await onRefresh();
    } catch {
      setMessage({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setPatchBusyId(null);
    }
  }

  return (
    <>
      <div className="panel mt-5 flex flex-col gap-3 p-4 sm:p-5">
        <div>
          <h3 className="font-display text-sm font-bold">Kelola Divisi / Departement</h3>
          <p className="mt-0.5 text-[11px] soft">
            Tambah atau hapus pilihan divisi untuk form Sign Up. Divisi inti (HRD dan Finance) tidak dapat dihapus.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {divisions.map((d) => {
              const locked = d === HRD_DIVISION || d === FINANCE_DIVISION;
              return (
                <span
                  key={d}
                  className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  {d}
                  {locked ? (
                    <span className="text-[10px] tx-gold">inti</span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Hapus divisi ${d}`}
                      onClick={() => void removeDivision(d)}
                      className="rounded-full px-1 text-red-400 hover:underline"
                    >
                      ×
                    </button>
                  )}
                </span>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={newDivision}
              onChange={(e) => setNewDivision(e.target.value)}
              placeholder="Nama divisi baru, mis. Operasional"
              className="field2 max-w-xs flex-1"
              aria-label="Nama divisi baru"
            />
            <PressButton size="sm" onClick={() => void addDivision()}>
              + Tambah Divisi
            </PressButton>
          </div>
        </div>
      </div>

      {message ? <Toast message={message.text} tone={message.tone} /> : null}

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
          <h3 className="font-display text-base font-bold">Kontrol Akses &amp; Fitur User</h3>
          <p className="mt-0.5 text-[11px] soft">
            Klik dashboard atau fitur langsung pada kartu user. Tombol berwarna emas = aktif. Perubahan langsung
            dipakai user saat dashboard dimuat ulang.
          </p>
        </div>
        <div className="grid gap-3 p-4 lg:grid-cols-2">
          {nonAdminUsers.length === 0 ? (
            <p className="px-1 py-6 text-sm soft lg:col-span-2">Belum ada user yang dapat diatur.</p>
          ) : (
            nonAdminUsers.map((u) => (
              <div
                key={u.id}
                className="rounded-2xl border p-4"
                style={{
                  borderColor: u.accessRequest ? "var(--gold)" : "var(--line)",
                  background: "var(--card)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Avatar nama={u.nama} size={9} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{u.nama}</p>
                    <p className="truncate text-[11px] soft">@{u.username}</p>
                  </div>
                  <span className="chip">{u.division}</span>
                  <span className={`chip ${u.role === "pekerja" ? "" : "chip-gold"}`}>{roleLabel[u.role]}</span>
                </div>

                {u.division === FINANCE_DIVISION ? (
                  <p className="mt-2 text-[11px] soft">
                    Finance sama seperti HRD:{" "}
                    <b className={u.financeSameAsHRD ? "tx-gold" : ""}>
                      {u.financeSameAsHRD ? "Ya (dashboard Finance)" : "Tidak (dashboard Pekerja)"}
                    </b>
                  </p>
                ) : null}

                {u.accessRequest ? (
                  <div className="mt-3 rounded-xl border border-gold/30 bg-gold/[0.08] p-3">
                    <p className="text-[10px] font-semibold tracking-wider uppercase tx-gold">
                      Permintaan Fitur
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">{u.accessRequest}</p>
                    <PressButton
                      size="sm"
                      variant="blue"
                      disabled={patchBusyId === u.id}
                      onClick={() => void patchUser(u.id, { clearAccessRequest: true })}
                      className="mt-2"
                    >
                      ✓ Tandai Selesai
                    </PressButton>
                  </div>
                ) : null}

                <p className="mt-3 text-[11px] font-semibold tracking-wider uppercase soft">Tampilan Dashboard</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ROLES.filter((r) => r !== "superadmin").map((r) => {
                    const activeRole = u.role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={activeRole}
                        disabled={patchBusyId === u.id}
                        onClick={() => {
                          if (activeRole) return;
                          void patchUser(u.id, {
                            role: r,
                            access: {},
                            ...(u.division === FINANCE_DIVISION ? { financeSameAsHRD: r !== "pekerja" } : {}),
                          });
                        }}
                        className={`chip cursor-pointer ${activeRole ? "chip-gold" : ""}`}
                      >
                        {activeRole ? "● " : "○ "}
                        {roleLabel[r]}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3 text-[11px] font-semibold tracking-wider uppercase soft">Fitur / Menu</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {MENUS_BY_ROLE[u.role].map((m) => {
                    const allowed = u.access[m.key] !== false;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        aria-pressed={allowed}
                        disabled={patchBusyId === u.id}
                        onClick={() =>
                          void patchUser(u.id, {
                            access: { ...u.access, [m.key]: !allowed },
                          })
                        }
                        className={`chip cursor-pointer ${allowed ? "chip-gold" : ""}`}
                      >
                        {allowed ? "✓ " : "○ "}
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <PressButton
                    size="sm"
                    variant="ghost"
                    disabled={patchBusyId === u.id}
                    onClick={() => void patchUser(u.id, { access: {} })}
                  >
                    ✓ Aktifkan Semua Fitur
                  </PressButton>
                  <span className="text-[10.5px] soft">
                    Tanda tangan: {u.signatureName ? "ada" : "tidak ada"}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
          <h3 className="font-display text-base font-bold">Account</h3>
          <span className="text-[11px] soft">
            Menampilkan {filtered.length} dari {users.length} akun terdaftar
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[1080px]">
            <thead>
              <tr>
                <th>
                  <span className="block">Nama</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari nama…"
                    value={qNama}
                    onChange={(e) => setQNama(e.target.value)}
                    aria-label="Cari nama"
                  />
                </th>
                <th>
                  <span className="block">Username</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari username…"
                    value={qUser}
                    onChange={(e) => setQUser(e.target.value)}
                    aria-label="Cari username"
                  />
                </th>
                <th>Email</th>
                <th>Divisi/Department</th>
                <th>No. Handphone</th>
                <th>Password</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm soft">
                    Tidak ada akun yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar nama={u.nama} size={8} />
                        <div className="min-w-0">
                          <p className="font-medium">{u.nama}</p>
                          <span className={`chip ${u.role === "superadmin" ? "chip-gold" : ""}`}>
                            {roleLabel[u.role]}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="text-[0.8rem]">@{u.username}</td>
                    <td className="text-[0.78rem] muted">{u.email}</td>
                    <td>
                      <span className="chip">{u.division}</span>
                    </td>
                    <td className="text-[0.78rem]">{u.phone || <span className="soft">Belum diisi</span>}</td>
                    <td className="font-mono text-[0.78rem]">{u.password || <span className="soft">— (GitHub)</span>}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PressButton
                          size="sm"
                          variant="blue"
                          disabled={busyId === u.id || !u.password}
                          onClick={() => void resend(u)}
                          title="Kirim ulang email berisi username & password"
                        >
                          ⟳ Refresh
                        </PressButton>
                        <HoldButton
                          holdMs={900}
                          disabled={u.role === "superadmin"}
                          onComplete={() => void removeUser(u)}
                          doneLabel="Terhapus"
                        >
                          🗑 Delete
                        </HoldButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t px-5 py-3 text-[11px] soft" style={{ borderColor: "var(--line)" }}>
          Klik <b>Refresh</b> untuk mengirim ulang email berisi Username &amp; Password. Tahan tombol{" "}
          <b>Delete</b> sampai penuh untuk menghapus akun beserta seluruh datanya.
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Item editor (Super Admin) — Jenis Pengeluaran, Deskripsi, Qty, Nominal
// ---------------------------------------------------------------------------

function ItemsEditor({ request, onSaved }: { request: AppRequest; onSaved: () => Promise<void> | void }) {
  const [items, setItems] = useState(() =>
    request.items.map((it) => ({
      id: it.id,
      jenis: it.jenis,
      deskripsi: it.deskripsi,
      qty: it.qty,
      nominal: it.nominal,
    })),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  function patch(id: string, p: Partial<(typeof items)[number]>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...p } : it)));
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${request.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan perubahan.", tone: "error" });
        return;
      }
      setMsg({ text: "Perubahan tersimpan dan PDF diperbarui.", tone: "ok" });
      await onSaved();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--card)" }}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-[11px]">
          <thead>
            <tr className="soft">
              <th className="pb-1.5 font-medium">Jenis Pengeluaran</th>
              <th className="pb-1.5 font-medium">Deskripsi</th>
              <th className="pb-1.5 font-medium">Qty</th>
              <th className="pb-1.5 font-medium">Nominal</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td className="pr-2 pb-1.5">
                  <input className="field2" value={it.jenis} onChange={(e) => patch(it.id, { jenis: e.target.value })} />
                </td>
                <td className="pr-2 pb-1.5">
                  <input
                    className="field2"
                    value={it.deskripsi}
                    onChange={(e) => patch(it.id, { deskripsi: e.target.value })}
                  />
                </td>
                <td className="pr-2 pb-1.5" style={{ width: 70 }}>
                  <input
                    type="number"
                    min={1}
                    className="field2"
                    value={it.qty}
                    onChange={(e) => patch(it.id, { qty: Number(e.target.value) })}
                  />
                </td>
                <td className="pb-1.5" style={{ width: 140 }}>
                  <input
                    type="number"
                    min={0}
                    className="field2"
                    value={it.nominal}
                    onChange={(e) => patch(it.id, { nominal: Number(e.target.value) })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] soft">
          Total baru: <b>{formatRupiah(items.reduce((s, it) => s + Number(it.nominal || 0), 0))}</b>
        </p>
        <PressButton size="sm" variant="blue" onClick={() => void save()} disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan Perubahan"}
        </PressButton>
      </div>
      {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3a) Request List
// ---------------------------------------------------------------------------

function RequestListPanel({ requests, onRefresh }: { requests: AppRequest[]; onRefresh: () => Promise<void> | void }) {
  const [qNama, setQNama] = useState("");
  const [qDivisi, setQDivisi] = useState("");
  const [openOwner, setOpenOwner] = useState<OwnerGroup | null>(null);
  const [openReqId, setOpenReqId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const n = qNama.trim().toLowerCase();
    const d = qDivisi.trim().toLowerCase();
    return groupByOwner(requests).filter(
      (g) => (!n || g.nama.toLowerCase().includes(n)) && (!d || g.divisi.toLowerCase().includes(d)),
    );
  }, [requests, qNama, qDivisi]);

  return (
    <>
      <div className="panel-solid mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
          <div>
            <h3 className="font-display text-base font-bold">Request List</h3>
            <p className="text-[11px] soft">
              Klik nama untuk membuka navigation drawer detail pengajuan user.
            </p>
          </div>
          <span className="text-[11px] soft">{groups.length} user · {requests.length} pengajuan</span>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[980px]">
            <thead>
              <tr>
                <th>
                  <span className="block">Nama</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari nama…"
                    value={qNama}
                    onChange={(e) => setQNama(e.target.value)}
                    aria-label="Cari nama"
                  />
                </th>
                <th>
                  <span className="block">Divisi/Departement</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari divisi…"
                    value={qDivisi}
                    onChange={(e) => setQDivisi(e.target.value)}
                    aria-label="Cari divisi"
                  />
                </th>
                <th>Total Nominal</th>
                <th>Selisih Nominal</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm soft">
                    Belum ada pengajuan.
                  </td>
                </tr>
              ) : (
                groups.map((g) => {
                  const total = g.requests.reduce((s, r) => s + r.nominal, 0);
                  const done = g.requests.filter((r) => r.status === "done").reduce((s, r) => s + r.nominal, 0);
                  return (
                    <tr key={g.ownerId}>
                      <td>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenOwner(g);
                            setOpenReqId(null);
                          }}
                          className="flex items-center gap-2.5 text-left hover:underline"
                        >
                          <Avatar nama={g.nama} size={8} />
                          <span>
                            <span className="block font-medium">{g.nama}</span>
                            <span className="block text-[11px] soft">@{g.username}</span>
                          </span>
                        </button>
                      </td>
                      <td className="text-[0.8rem]">{g.divisi}</td>
                      <td>
                        <HiddenMoney value={total} />
                      </td>
                      <td>
                        <HiddenMoney value={total - done} />
                      </td>
                      <td>
                        <StatusBreakdown requests={g.requests} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t px-5 py-3 text-[11px] soft" style={{ borderColor: "var(--line)" }}>
          Selisih Nominal = Total Nominal keseluruhan − total pengajuan yang sudah selesai (bukti transfer terunggah).
          Nominal tersembunyi — klik ikon mata untuk menampilkan.
        </p>
      </div>

      <SideDrawer
        open={Boolean(openOwner)}
        onClose={() => setOpenOwner(null)}
        title="Detail Pengajuan"
        subtitle={openOwner ? `${openOwner.nama} · @${openOwner.username}` : undefined}
        maxWidth="max-w-3xl"
      >
        {openOwner ? (
          <>
            <div className="panel p-4 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <p><span className="muted">Nama:</span> <b>{openOwner.nama}</b></p>
                <p><span className="muted">Divisi/Department:</span> <b>{openOwner.divisi}</b></p>
                <p><span className="muted">No. Handphone:</span> <b>{openOwner.phone || "Belum diisi"}</b></p>
              </div>
            </div>
            <h4 className="mt-5 text-[11px] font-semibold tracking-wider uppercase soft">
              Riwayat Pengajuan — Reimburse &amp; Budgeting
            </h4>
            <div className="mt-2 overflow-x-auto">
              <table className="dash-table min-w-[540px]">
                <thead>
                  <tr>
                    <th>Nomer</th>
                    <th>Tanggal Pengajuan</th>
                    <th>Total Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {openOwner.requests.flatMap((r) => {
                    const open = openReqId === r.id;
                    const rows = [
                      <tr key={r.id}>
                        <td>
                          <button
                            type="button"
                            onClick={() => setOpenReqId(open ? null : r.id)}
                            className="font-mono text-[11px] font-semibold tx-gold underline-offset-2 hover:underline"
                          >
                            {open ? "▾" : "▸"} {r.no}
                          </button>
                        </td>
                        <td className="text-[0.78rem]">{formatTanggal(r.tanggalPengajuan)}</td>
                        <td>
                          <HiddenMoney value={r.nominal} />
                        </td>
                      </tr>,
                    ];
                    if (open) {
                      rows.push(
                        <tr key={`${r.id}-items`}>
                          <td colSpan={3} className="pt-0">
                            <ItemsEditor request={r} onSaved={onRefresh} />
                          </td>
                        </tr>,
                      );
                    }
                    return rows;
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </SideDrawer>
    </>
  );
}

// ---------------------------------------------------------------------------
// 4a) Pending List
// ---------------------------------------------------------------------------

function PendingPanel({ requests, onRefresh }: { requests: AppRequest[]; onRefresh: () => Promise<void> | void }) {
  const [qNama, setQNama] = useState("");
  const [qDivisi, setQDivisi] = useState("");
  const [openOwner, setOpenOwner] = useState<OwnerGroup | null>(null);
  const [openReqId, setOpenReqId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "approve" | "reject"; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const pending = useMemo(
    () => requests.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance"),
    [requests],
  );

  const groups = useMemo(() => {
    const n = qNama.trim().toLowerCase();
    const d = qDivisi.trim().toLowerCase();
    return groupByOwner(pending).filter(
      (g) => (!n || g.nama.toLowerCase().includes(n)) && (!d || g.divisi.toLowerCase().includes(d)),
    );
  }, [pending, qNama, qDivisi]);

  async function apply() {
    if (!confirm) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/requests/${confirm.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: confirm.kind === "approve" ? "superadmin_approve" : "superadmin_reject",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMessage({ text: data.error || "Gagal memproses pengajuan.", tone: "error" });
        return;
      }
      setMessage({
        text:
          confirm.kind === "approve"
            ? "Pengajuan di-approve Super Admin dan berjalan ke tahap selanjutnya."
            : "Pengajuan di-reject Super Admin. Status menjadi Pengajuan di Tolak.",
        tone: "ok",
      });
      setConfirm(null);
      await onRefresh();
      setOpenOwner(null);
      setOpenReqId(null);
    } catch {
      setMessage({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {message ? <Toast message={message.text} tone={message.tone} /> : null}
      <div className="panel-solid mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
          <div>
            <h3 className="font-display text-base font-bold">Pending List</h3>
            <p className="text-[11px] soft">
              Pengajuan yang belum di-approve HRD maupun Finance. Super Admin dapat langsung Approve / Reject.
            </p>
          </div>
          <span className="text-[11px] soft">{groups.length} user · {pending.length} pengajuan pending</span>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[760px]">
            <thead>
              <tr>
                <th>
                  <span className="block">Nama</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari nama…"
                    value={qNama}
                    onChange={(e) => setQNama(e.target.value)}
                    aria-label="Cari nama"
                  />
                </th>
                <th>
                  <span className="block">Divisi/Departement</span>
                  <input
                    className="field2 mt-1 py-1 text-[11px] font-normal normal-case"
                    placeholder="Cari divisi…"
                    value={qDivisi}
                    onChange={(e) => setQDivisi(e.target.value)}
                    aria-label="Cari divisi"
                  />
                </th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-10 text-center text-sm soft">
                    Tidak ada pengajuan pending.
                  </td>
                </tr>
              ) : (
                groups.map((g) => (
                  <tr key={g.ownerId}>
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenOwner(g);
                          setOpenReqId(null);
                        }}
                        className="flex items-center gap-2.5 text-left hover:underline"
                      >
                        <Avatar nama={g.nama} size={8} />
                        <span>
                          <span className="block font-medium">{g.nama}</span>
                          <span className="block text-[11px] soft">@{g.username}</span>
                        </span>
                      </button>
                    </td>
                    <td className="text-[0.8rem]">{g.divisi}</td>
                    <td>
                      <span className="chip chip-amber">Pengajuan · {g.requests.length} pending</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={Boolean(openOwner)}
        onClose={() => setOpenOwner(null)}
        title="Detail Pending"
        subtitle={openOwner ? `${openOwner.nama} · @${openOwner.username}` : undefined}
        maxWidth="max-w-3xl"
      >
        {openOwner ? (
          <>
            <div className="panel p-4 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <p><span className="muted">Nama:</span> <b>{openOwner.nama}</b></p>
                <p><span className="muted">Divisi/Department:</span> <b>{openOwner.divisi}</b></p>
                <p><span className="muted">No. Handphone:</span> <b>{openOwner.phone || "Belum diisi"}</b></p>
              </div>
            </div>
            <h4 className="mt-5 text-[11px] font-semibold tracking-wider uppercase soft">
              Pengajuan Menunggu Keputusan
            </h4>
            <div className="mt-2 overflow-x-auto">
              <table className="dash-table min-w-[540px]">
                <thead>
                  <tr>
                    <th>Nomer</th>
                    <th>Tanggal Pengajuan</th>
                    <th>Total Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {openOwner.requests.flatMap((r) => {
                    const open = openReqId === r.id;
                    const rows = [
                      <tr key={r.id}>
                        <td>
                          <button
                            type="button"
                            onClick={() => setOpenReqId(open ? null : r.id)}
                            className="font-mono text-[11px] font-semibold tx-gold underline-offset-2 hover:underline"
                          >
                            {open ? "▾" : "▸"} {r.no}
                          </button>
                        </td>
                        <td className="text-[0.78rem]">{formatTanggal(r.tanggalPengajuan)}</td>
                        <td>
                          <HiddenMoney value={r.nominal} defaultHidden={false} />
                        </td>
                      </tr>,
                    ];
                    if (open) {
                      rows.push(
                        <tr key={`${r.id}-detail`}>
                          <td colSpan={3} className="pt-0">
                            <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--card)" }}>
                              <p className="text-[11px] soft">
                                {r.kategori} · {r.status === "pending_hrd" ? "Menunggu Approval HRD" : "Menunggu Approval Finance"}
                              </p>
                              {r.items.length > 0 ? (
                                <table className="mt-2 w-full text-left text-[11px]">
                                  <thead>
                                    <tr className="soft">
                                      <th className="pb-1 font-medium">Jenis Pengeluaran</th>
                                      <th className="pb-1 font-medium">Deskripsi</th>
                                      <th className="pb-1 font-medium">Qty</th>
                                      <th className="pb-1 font-medium">Nominal</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {r.items.map((it) => (
                                      <tr key={it.id}>
                                        <td className="py-0.5 pr-2">{it.jenis}</td>
                                        <td className="py-0.5 pr-2">{it.deskripsi}</td>
                                        <td className="py-0.5 pr-2">{it.qty}</td>
                                        <td className="py-0.5">{formatRupiah(it.nominal)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              ) : null}
                              <div className="mt-3 flex flex-wrap gap-2">
                                <ApproveFlipButton
                                  label="Approval"
                                  onApprove={() => setConfirm({ kind: "approve", id: r.id })}
                                />
                                <PressButton
                                  size="sm"
                                  variant="red"
                                  onClick={() => setConfirm({ kind: "reject", id: r.id })}
                                >
                                  ✕ Reject
                                </PressButton>
                              </div>
                            </div>
                          </td>
                        </tr>,
                      );
                    }
                    return rows;
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirm)}
        question={
          confirm?.kind === "approve"
            ? "Yakin kah Anda untuk meng-approve list ini ?"
            : "Yakin kah Anda untuk meng-reject list ini ?"
        }
        hint={confirm?.kind === "approve" ? "Pengajuan berjalan ke tahap selanjutnya." : "Status menjadi Pengajuan di Tolak."}
        confirmLabel={confirm?.kind === "approve" ? "Yes Accept" : "Yes Reject"}
        tone={confirm?.kind === "approve" ? "approve" : "reject"}
        busy={busy}
        onConfirm={() => void apply()}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}

export type { AppRequest, AccountRow as AccountUser };
