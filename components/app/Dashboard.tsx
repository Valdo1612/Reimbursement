"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  FINANCE_DIVISION,
  HRD_DIVISION,
  MENUS_BY_ROLE,
  roleLabel,
  statusLabel,
  type AppRequest,
  type AppUser,
  type Kategori,
  type Role,
} from "@/lib/types";
import RequestForm from "./RequestForm";
import ApprovalPanel from "./ApprovalPanel";
import { BudgetProofPanel, DonePanel, TransferUploadPanel, WorkerBudgetPanel } from "./WorkPanels";
import SuperAdmin, { type AccountRow } from "./SuperAdmin";
import InstallAppButton from "./InstallAppButton";
import { Avatar, PressButton, ProgressIndicators, ThemeToggle, Toast } from "./Ui";

type MenuKey = string;

/** Fetch dengan batas waktu agar dashboard tidak pernah menggantung lama. */
async function fetchWithTimeout(url: string, ms = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { cache: "no-store", signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function canEdit(r: AppRequest): boolean {
  return r.status === "pending_hrd" || r.status === "pending_finance" || r.status === "rejected";
}

function RealtimeWatcher({
  username,
  privileged,
  onPing,
}: {
  username: string;
  privileged: boolean;
  onPing: () => void;
}) {
  const feed = useQuery(api.status.list, privileged ? {} : { username });
  const last = useMemo(() => {
    if (!feed || feed.length === 0) return 0;
    return feed.reduce((m, f) => Math.max(m, f.at), 0);
  }, [feed]);
  const prev = useRef(0);
  useEffect(() => {
    if (last && last !== prev.current) {
      prev.current = last;
      onPing();
    }
  }, [last, onPing]);
  return null;
}

export default function Dashboard() {
  const router = useRouter();
  const { signOut } = useClerk();
  const [me, setMe] = useState<AppUser | null>(null);
  const [requests, setRequests] = useState<AppRequest[]>([]);
  const [users, setUsers] = useState<AccountRow[]>([]);
  const [divisions, setDivisions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState<MenuKey>("");
  const [creating, setCreating] = useState<Kategori | null>(null);
  const [editing, setEditing] = useState<AppRequest | null>(null);

  const busyRef = useRef(false);
  const hasMeRef = useRef(false);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      // Saat kembali ke tab/aplikasi, sesi Clerk kadang belum siap: coba ulang sebelum menyerah.
      let meRes = await fetchWithTimeout("/api/me");
      for (let attempt = 0; meRes.status === 401 && attempt < 3; attempt++) {
        await new Promise((r) => window.setTimeout(r, 700));
        meRes = await fetchWithTimeout("/api/me");
      }
      if (meRes.status === 401) {
        hasMeRef.current = false;
        setMe(null);
        setLoadError("Akun belum terdaftar. Super Admin harus masuk lewat Continue with GitHub; user lain harus Sign Up.");
        return;
      }
      if (!meRes.ok) throw new Error(`HTTP ${meRes.status}`);
      const meData = (await meRes.json()) as { user: AppUser };
      hasMeRef.current = true;
      setMe(meData.user);
      setLoadError(null);
      const [reqRes, divRes] = await Promise.all([
        fetchWithTimeout("/api/requests"),
        fetchWithTimeout("/api/divisions"),
      ]);
      if (!reqRes.ok || !divRes.ok) throw new Error("Data belum dapat dimuat.");
      const reqData = (await reqRes.json()) as { requests?: AppRequest[] };
      const divData = (await divRes.json()) as { divisions?: string[] };
      setRequests(reqData.requests ?? []);
      setDivisions(divData.divisions ?? []);
      if (meData.user.role === "superadmin") {
        const uRes = await fetchWithTimeout("/api/users");
        if (uRes.ok) {
          const uData = (await uRes.json()) as { users?: AccountRow[] };
          setUsers(uData.users ?? []);
        }
      }
    } catch {
      // Bila data sebelumnya sudah tampil, biarkan tetap tampil dan coba lagi otomatis.
      if (!hasMeRef.current) {
        setLoadError("Server belum merespons (koneksi lambat). Sistem akan mencoba lagi otomatis — tekan Coba Lagi bila perlu.");
      }
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => void refresh(), 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onPageShow = () => void refresh();
    const onOnline = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  const role: Role | null = me?.role ?? null;
  const visibleMenus = useMemo(() => {
    if (!me) return [];
    return MENUS_BY_ROLE[me.role].filter((m) => me.access[m.key] !== false);
  }, [me]);

  useEffect(() => {
    if (!active && visibleMenus.length > 0) setActive(visibleMenus[0].key);
  }, [active, visibleMenus]);

  const activeKey = active || visibleMenus[0]?.key || "";
  const activeDef = visibleMenus.find((m) => m.key === activeKey) ?? null;

  const mine = useMemo(() => {
    if (!me) return [];
    return requests.filter((r) => r.ownerId === me.id);
  }, [requests, me]);

  const pendingAll = useMemo(
    () => requests.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance"),
    [requests],
  );

  function menuCount(key: string): number | undefined {
    if (!me) return undefined;
    if (me.role === "superadmin") {
      if (key === "account") return users.length;
      if (key === "request") return requests.length;
      if (key === "pending") return pendingAll.length;
      return undefined;
    }
    if (key === "pengajuan" && me.role !== "pekerja") return undefined;
    if (me.role === "pekerja") {
      if (key === "pengajuan") return mine.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance").length;
      if (key === "diterima") return mine.filter((r) => r.status === "approved_finance").length;
      if (key === "approve_budgeting")
        return mine.filter(
          (r) =>
            r.kategori === "Budgeting" &&
            (r.status === "pending_proof" || r.status === "proof_uploaded" || r.status === "done"),
        ).length;
      if (key === "pending_proof")
        return mine.filter(
          (r) => r.kategori === "Budgeting" && (r.status === "pending_proof" || r.status === "proof_uploaded"),
        ).length;
      if (key === "selesai") return mine.filter((r) => r.status === "done").length;
      if (key === "ditolak") return mine.filter((r) => r.status === "rejected").length;
    }
    if (me.role === "hrd" || me.role === "finance" || me.role === "hrd_finance") {
      if (key === "approval") {
        return requests.filter((r) =>
          me.role === "hrd"
            ? r.status === "pending_hrd"
            : me.role === "finance"
              ? r.status === "pending_finance"
              : r.status === "pending_hrd" || r.status === "pending_finance",
        ).length;
      }
      if (key === "reject") {
        return requests.filter(
          (r) =>
            r.status === "rejected" &&
            (me.role === "hrd"
              ? r.rejectedBy === "HRD"
              : me.role === "finance"
                ? r.rejectedBy === "Finance"
                : r.rejectedBy === "HRD" || r.rejectedBy === "Finance"),
        ).length;
      }
      if (key === "upload") {
        return requests.filter((r) => r.kategori === "Reimburse" && r.status === "approved_finance").length;
      }
      if (key === "pending_proof") {
        return requests.filter(
          (r) => r.kategori === "Budgeting" && (r.status === "pending_proof" || r.status === "proof_uploaded"),
        ).length;
      }
      if (key === "selesai") {
        return requests.filter((r) => r.status === "done").length;
      }
    }
    return undefined;
  }

  async function doSignOut() {
    await signOut();
    router.push("/sign-in");
  }

  if (loading) {
    return (
      <div className="app-shell flex min-h-screen flex-col items-center justify-center gap-2 text-sm muted">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-gold/30 border-t-gold" aria-hidden="true" />
        <span>Memuat dashboard…</span>
        <span className="text-[11px] soft">Menyambungkan ke server ASNET…</span>
      </div>
    );
  }

  if (loadError || !me) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center px-4">
        <div className="panel-solid max-w-md p-6 text-center">
          <h1 className="font-display text-xl font-bold">Tidak dapat membuka dashboard</h1>
          <p className="mt-2 text-sm muted">{loadError}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <PressButton onClick={() => void refresh()}>Coba Lagi</PressButton>
            <PressButton variant="ghost" onClick={() => void doSignOut()}>
              Keluar
            </PressButton>
          </div>
        </div>
      </div>
    );
  }

  const initials = me.nama
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {process.env.NEXT_PUBLIC_CONVEX_URL?.replace(/\/+$/, "") ? (
        <RealtimeWatcher
          username={me.username}
          privileged={me.role !== "pekerja"}
          onPing={() => void refresh()}
        />
      ) : null}

      <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col gap-4 px-3 py-4 sm:px-5 lg:flex-row lg:gap-5 lg:py-5">
        {/* Sidebar */}
        <aside className="panel-solid shrink-0 p-4 lg:sticky lg:top-5 lg:flex lg:h-[calc(100vh-2.5rem)] lg:w-64 lg:flex-col">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/icon-asnet.png" alt="Logo ASNET" width={38} height={38} className="h-9 w-9 rounded-xl object-cover ring-1 ring-gold/30" />
              <span className="leading-tight">
                <span className="block font-display text-sm font-bold tracking-[0.16em] tx-gold">ASNET</span>
                <span className="block text-[10px] muted">Reimburse and Budgeting</span>
              </span>
            </div>
            <span className="lg:hidden">
              <ThemeToggle />
            </span>
          </div>

          <div className="mt-4 hidden items-center gap-3 rounded-2xl border p-3 lg:flex" style={{ borderColor: "var(--line)" }}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold-soft to-gold-deep font-display text-xs font-bold text-ink">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Halo, {me.nama}</p>
              <p className="truncate text-[10px] muted">{me.division}</p>
            </div>
          </div>

          {visibleMenus.length === 0 ? (
            <p className="mt-4 rounded-xl border border-red-400/25 bg-red-400/5 px-3 py-2.5 text-[11px] leading-relaxed text-red-400">
              Semua menu untuk akun ini sedang dinonaktifkan oleh Super Admin.
            </p>
          ) : (
            <nav
              className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:mt-5 lg:flex-col lg:overflow-visible lg:pb-0"
              aria-label="Menu utama"
            >
              {visibleMenus.map((m) => {
                const count = menuCount(m.key);
                const isActive = m.key === activeKey;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setActive(m.key)}
                    aria-current={isActive ? "page" : undefined}
                    className="flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors lg:w-full"
                    style={
                      isActive
                        ? {
                            background: "var(--nav-active-bg)",
                            color: "var(--nav-active-fg)",
                            fontWeight: 700,
                            boxShadow: "0 10px 24px -14px rgba(246,181,30,0.8)",
                          }
                        : { color: "var(--muted)" }
                    }
                  >
                    <span className="min-w-0 flex-1 whitespace-nowrap lg:whitespace-normal lg:[overflow-wrap:anywhere]">
                      {m.label}
                      {m.soon ? <span className="ml-1 text-[9px] opacity-70">(MENYUSUL)</span> : null}
                    </span>
                    {typeof count === "number" ? (
                      <span
                        className="shrink-0 self-center rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap"
                        style={{ background: isActive ? "rgba(0,0,0,0.14)" : "var(--card)", color: isActive ? "var(--nav-active-fg)" : "var(--muted)" }}
                      >
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="mt-auto hidden pt-5 lg:block">
            <div className="rounded-2xl border p-3" style={{ borderColor: "var(--line)" }}>
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold-deep font-display text-[10px] font-bold text-ink">
                  {initials}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-xs font-semibold">{me.nama}</span>
                  <span className="block text-[10px] tracking-wider uppercase tx-gold">{roleLabel[me.role]}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActive("profile")}
                className="btn3d ghost sm mt-3 w-full justify-center"
                aria-current={activeKey === "profile" ? "page" : undefined}
              >
                👤 Profile
              </button>
              <PressButton variant="ghost" size="sm" onClick={() => void doSignOut()} className="mt-2 w-full justify-center">
                Keluar
              </PressButton>
            </div>
          </div>
        </aside>

        {/* Konten */}
        <main className="min-w-0 flex-1 pb-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] tracking-[0.2em] uppercase soft">Dashboard {roleLabel[me.role]}</p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {activeKey === "profile" ? "Profile" : (activeDef?.label ?? roleLabel[me.role])}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden lg:inline-flex">
                <ThemeToggle />
              </span>
              <span className="chip chip-gold uppercase">{roleLabel[me.role]}</span>
              <button
                type="button"
                onClick={() => setActive("profile")}
                className="btn3d ghost sm lg:hidden"
              >
                👤 Profile
              </button>
              <button type="button" onClick={() => void doSignOut()} className="btn3d ghost sm lg:hidden">
                Keluar
              </button>
              {me.role !== "superadmin" ? <InstallAppButton /> : null}
            </div>
          </div>

          {!me.phone ? (
            <button
              type="button"
              onClick={() => setActive("profile")}
              className="mt-4 flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-left text-xs text-amber-500"
            >
              <span>
                <b>No. HP belum diisi.</b> No. HP wajib dilengkapi di menu Profile.
              </span>
              <span className="font-semibold underline">Isi sekarang →</span>
            </button>
          ) : null}

          {role === "superadmin" ? (
            activeKey === "profile" ? (
              <ProfilePanel user={me} onSaved={refresh} />
            ) : (
              <SuperAdmin
                panel={(activeKey as "home" | "account" | "request" | "pending") || "home"}
                requests={requests}
                users={users}
                divisions={divisions}
                onRefresh={refresh}
              />
            )
          ) : activeKey === "profile" ? (
            <ProfilePanel user={me} onSaved={refresh} />
          ) : (role === "hrd" || role === "finance" || role === "hrd_finance") &&
            (activeKey === "approval" || activeKey === "reject") ? (
            <ApprovalPanel role={role} menuKey={activeKey} requests={requests} onChanged={refresh} />
          ) : (role === "hrd" || role === "finance" || role === "hrd_finance") && activeKey === "upload" ? (
            <TransferUploadPanel requests={requests} onChanged={refresh} />
          ) : (role === "hrd" || role === "finance" || role === "hrd_finance") && activeKey === "pending_proof" ? (
            <BudgetProofPanel requests={requests} onChanged={refresh} />
          ) : (role === "hrd" || role === "finance" || role === "hrd_finance") && activeKey === "selesai" ? (
            <DonePanel requests={requests} />
          ) : me.role === "pekerja" && (activeKey === "approve_budgeting" || activeKey === "pending_proof") ? (
            <WorkerBudgetPanel user={me} requests={mine} mode={activeKey} onChanged={refresh} />
          ) : activeDef?.soon ? (
            <SoonPanel label={activeDef.label} />
          ) : (
            <OwnRequests
              user={me}
              activeKey={activeKey}
              requests={me.role === "pekerja" || activeKey === "pengajuan" ? mine : mine}
              onCreate={(k) => setCreating(k)}
              onEdit={(r) => setEditing(r)}
              allowCreate={activeKey === "pengajuan" && me.role !== "superadmin"}
            />
          )}
        </main>
      </div>

      {creating ? (
        <RequestForm
          kategori={creating}
          user={me}
          onCancel={() => setCreating(null)}
          onDone={() => void refresh()}
        />
      ) : null}
      {editing ? (
        <RequestForm
          kategori={editing.kategori}
          user={me}
          initial={editing}
          onCancel={() => setEditing(null)}
          onDone={() => void refresh()}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel Profile (semua user)
// ---------------------------------------------------------------------------

function ProfilePanel({ user, onSaved }: { user: AppUser; onSaved: () => Promise<void> | void }) {
  const [phone, setPhone] = useState(user.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [sigBusy, setSigBusy] = useState(false);
  const [sigMsg, setSigMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [featureReq, setFeatureReq] = useState(user.accessRequest ?? "");
  const [reqBusy, setReqBusy] = useState(false);
  const [reqMsg, setReqMsg] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const sigEligible =
    user.division === HRD_DIVISION ||
    user.division === FINANCE_DIVISION ||
    user.role === "hrd" ||
    user.role === "finance" ||
    user.role === "hrd_finance";

  async function uploadSignature(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    setSigMsg(null);
    setSigBusy(true);
    try {
      const fd = new FormData();
      fd.set("signature", file);
      const res = await fetch("/api/me/signature", { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setSigMsg({ text: data.error || "Gagal menyimpan tanda tangan.", tone: "error" });
        e.target.value = "";
        return;
      }
      setSigMsg({ text: "Tanda tangan tersimpan.", tone: "ok" });
      await onSaved();
    } catch {
      setSigMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setSigBusy(false);
    }
  }

  async function sendFeatureRequest() {
    const text = featureReq.trim();
    if (text.length < 3) {
      setReqMsg({ text: "Tulis permintaan fitur atau akses minimal 3 karakter.", tone: "error" });
      return;
    }
    setReqBusy(true);
    setReqMsg(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessRequest: text }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setReqMsg({ text: data.error || "Gagal mengirim permintaan.", tone: "error" });
        return;
      }
      setReqMsg({ text: "Permintaan terkirim ke Super Admin.", tone: "ok" });
      await onSaved();
    } catch {
      setReqMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setReqBusy(false);
    }
  }

  async function save() {
    if (!phone.trim()) {
      setMsg({ text: "No. HP wajib diisi.", tone: "error" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ text: data.error || "Gagal menyimpan No. HP.", tone: "error" });
        return;
      }
      setMsg({ text: "No. HP tersimpan.", tone: "ok" });
      await onSaved();
    } catch {
      setMsg({ text: "Tidak dapat menghubungi server.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <div className="panel-solid p-5">
        <h2 className="font-display text-base font-bold">Informasi Akun</h2>
        <div className="mt-4 space-y-3">
          <div>
            <p className="mb-1 text-[11px] font-medium muted">Nama</p>
            <input className="field2" value={user.nama} readOnly disabled />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-medium muted">Username</p>
            <input className="field2" value={user.username} readOnly disabled />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-medium muted">E-mail</p>
            <input className="field2" value={user.email} readOnly disabled />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-medium muted">
              No. HP <span className="text-red-400">*</span> (wajib diisi)
            </p>
            <input
              className="field2"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="eg: 0812-3456-7890"
              inputMode="tel"
            />
          </div>
          {msg ? <Toast message={msg.text} tone={msg.tone} /> : null}
          <PressButton onClick={() => void save()} disabled={busy}>
            {busy ? "Menyimpan…" : "💾 Simpan Profile"}
          </PressButton>
        </div>
      </div>

      <div className="panel-solid p-5">
        <h2 className="font-display text-base font-bold">Tanda Tangan</h2>
        {user.division === HRD_DIVISION || user.division === FINANCE_DIVISION ? (
          user.signatureFileId ? (
            <>
              <p className="mt-1 text-[11px] soft">
                File tanda tangan yang diunggah saat Sign Up ({user.signatureName || "tanda tangan"}).
              </p>
              <div className="mt-3 rounded-2xl bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${user.signatureFileId}`}
                  alt="Tanda tangan"
                  className="max-h-40 w-auto object-contain"
                />
              </div>
              <a
                href={`/api/files/${user.signatureFileId}?download=1`}
                className="btn3d ghost sm mt-3 inline-flex"
              >
                ⬇ Download tanda tangan
              </a>
            </>
          ) : (
            <p className="mt-2 text-xs text-red-400">Tanda tangan belum ada. Unggah di bawah ini.</p>
          )
        ) : (
          <p className="mt-2 text-xs muted">
            Khusus Divisi {HRD_DIVISION} dan Finance. Divisi Anda: <b>{user.division}</b>.
          </p>
        )}
        {sigEligible ? (
          <div className="mt-4">
            <label htmlFor="profile-signature" className="mb-1.5 block text-[11px] font-medium muted">
              Upload / Ganti Tanda Tangan (PNG/JPG/WEBP, maks. 2 MB)
            </label>
            <input
              id="profile-signature"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={sigBusy}
              onChange={(e) => void uploadSignature(e)}
              className="field2 text-[11px] file:mr-2 file:rounded-md file:border-0 file:bg-gold/20 file:px-2 file:py-1 file:text-[10px] file:font-semibold file:text-gold-soft"
            />
            {sigMsg ? <Toast message={sigMsg.text} tone={sigMsg.tone} /> : null}
          </div>
        ) : null}
        <div className="mt-5 rounded-2xl border p-3 text-[11px] muted" style={{ borderColor: "var(--line)" }}>
          <p>Peran: <b>{roleLabel[user.role]}</b></p>
          {user.financeSameAsHRD !== null ? (
            <p className="mt-1">
              Jawaban Finance: <b>{user.financeSameAsHRD ? "Ya (menu Finance)" : "Tidak (menu Pekerja)"}</b>
            </p>
          ) : null}
          <p className="mt-1">Menu aktif: {MENUS_BY_ROLE[user.role].filter((m) => user.access[m.key] !== false).map((m) => m.label).join(", ") || "-"}</p>
        </div>
      </div>

      {user.role !== "superadmin" ? (
        <div className="panel-solid p-5 lg:col-span-2">
          <h2 className="font-display text-base font-bold">Minta Fitur / Akses</h2>
          <p className="mt-1 text-[11px] soft">
            Tulis fitur atau akses yang Anda butuhkan. Super Admin akan melihat permintaan ini dan dapat
            mengaktifkannya cukup dengan klik tombol fitur.
          </p>
          {user.accessRequest ? (
            <p className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2.5 text-xs">
              Permintaan terakhir: <b>{user.accessRequest}</b>
            </p>
          ) : null}
          <textarea
            className="field2 mt-3 min-h-20 w-full"
            value={featureReq}
            maxLength={500}
            onChange={(e) => setFeatureReq(e.target.value)}
            placeholder="Contoh: Saya butuh akses menu Approval dan Upload Bukti Transfer."
            aria-label="Permintaan fitur atau akses"
          />
          {reqMsg ? <Toast message={reqMsg.text} tone={reqMsg.tone} /> : null}
          <PressButton className="mt-3" onClick={() => void sendFeatureRequest()} disabled={reqBusy}>
            {reqBusy ? "Mengirim…" : "📨 Kirim Permintaan ke Super Admin"}
          </PressButton>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel "Pengajuan" untuk Pekerja / HRD / Finance
// ---------------------------------------------------------------------------

function OwnRequests({
  user,
  activeKey,
  requests,
  allowCreate,
  onCreate,
  onEdit,
}: {
  user: AppUser;
  activeKey: string;
  requests: AppRequest[];
  allowCreate: boolean;
  onCreate: (k: Kategori) => void;
  onEdit: (r: AppRequest) => void;
}) {
  const [picker, setPicker] = useState(false);
  const [q, setQ] = useState("");

  const all = useMemo(
    () => (user.role === "pekerja" ? requests : requests.filter((r) => r.ownerId === user.id)),
    [requests, user],
  );

  const pending = all.filter((r) => r.status === "pending_hrd" || r.status === "pending_finance");
  const diterima = all.filter((r) => r.status === "approved_finance");
  const selesai = all.filter((r) => r.status === "done");
  const ditolak = all.filter((r) => r.status === "rejected");

  let rows = all;
  if (activeKey === "pengajuan" && user.role === "pekerja") rows = pending;
  else if (activeKey === "diterima") rows = diterima;
  else if (activeKey === "selesai") rows = selesai;
  else if (activeKey === "ditolak") rows = ditolak;

  const ql = q.trim().toLowerCase();
  const filtered = ql
    ? rows.filter((r) =>
        [r.no, r.keperluan, r.kategori, statusLabel(r), r.tanggalPengajuan].some((v) =>
          String(v).toLowerCase().includes(ql),
        ),
      )
    : rows;

  const stats = [
    { label: "Total Pengajuan", value: all.length, hint: "Seluruh pengajuan Anda" },
    { label: "Pengajuan", value: pending.length, hint: "Menunggu approval HRD / Finance" },
    { label: "Pengajuan Selesai", value: selesai.length, hint: "Bukti transfer sudah diunggah" },
    { label: "Pengajuan di Tolak", value: ditolak.length, hint: "Ditolak HRD / Finance / Super Admin" },
  ];

  return (
    <>
      {allowCreate ? (
        <div className="panel mt-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">Buat Pengajuan Baru</h2>
              <p className="mt-0.5 text-[11px] soft">
                Klik tombol Pengajuan lalu pilih Reimburse atau Budgeting. Nomor form dibuat otomatis oleh
                backend saat Submit.
              </p>
            </div>
            <PressButton onClick={() => setPicker((v) => !v)}>+ Pengajuan</PressButton>
          </div>
          {picker ? (
            <div className="mt-4 grid gap-3 rounded-2xl border p-3 sm:grid-cols-2" style={{ borderColor: "var(--line)" }}>
              <button
                type="button"
                onClick={() => {
                  setPicker(false);
                  onCreate("Reimburse");
                }}
                className="btn3d sm justify-center py-4 text-sm"
              >
                + Reimburse
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicker(false);
                  onCreate("Budgeting");
                }}
                className="btn3d violet sm justify-center py-4 text-sm"
              >
                + Budgeting
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="panel card-hover p-4">
            <p className="text-xs font-medium muted">{s.label}</p>
            <p className="mt-2 font-display text-3xl font-bold tx-gold">{s.value}</p>
            <p className="mt-1 text-[11px] soft">{s.hint}</p>
          </div>
        ))}
      </div>

      <div className="panel-solid mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <h2 className="font-display text-base font-bold">
            Daftar Pengajuan <span className="text-xs font-normal soft">({filtered.length} data)</span>
          </h2>
          <input
            className="field2 max-w-xs py-1.5"
            placeholder="Cari nomor / keperluan / status…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Cari pengajuan"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[900px]">
            <thead>
              <tr>
                <th>Nomor Pengajuan</th>
                <th>Tanggal Pengajuan</th>
                <th>Keperluan</th>
                <th>Kategori</th>
                <th>Total Nominal</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm soft">
                    Belum ada pengajuan pada kategori ini.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-mono text-xs font-semibold tx-gold">{r.no}</p>
                      <p className="mt-0.5 text-[10.5px] soft">{r.nama}</p>
                    </td>
                    <td className="text-[0.78rem]">{formatTanggal(r.tanggalPengajuan)}</td>
                    <td className="text-[0.78rem]">{r.keperluan}</td>
                    <td>
                      <span className={`chip ${r.kategori === "Reimburse" ? "chip-blue" : "chip-violet"}`}>
                        {r.kategori}
                      </span>
                    </td>
                    <td className="font-semibold whitespace-nowrap">{formatRupiah(r.nominal)}</td>
                    <td>
                      <p className="text-[11px] font-medium">{statusLabel(r)}</p>
                      <div className="mt-1.5">
                        <ProgressIndicators request={r} />
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        {user.role === "pekerja" && canEdit(r) ? (
                          <PressButton size="sm" variant="gold" onClick={() => onEdit(r)}>
                            ✎ Edit Pengajuan
                          </PressButton>
                        ) : null}
                        {r.pdfFileId ? (
                          <>
                            <a
                              href={`/api/files/${r.pdfFileId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn3d ghost sm"
                            >
                              👁 PDF
                            </a>
                            <a
                              href={`/api/files/${r.pdfFileId}?download=1`}
                              download={`${r.no.replace(/\//g, "-")}.pdf`}
                              className="btn3d ghost sm"
                            >
                              ⬇
                            </a>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function SoonPanel({ label }: { label: string }) {
  return (
    <div className="panel-solid mt-5 p-8 text-center">
      <p className="chip chip-gold mx-auto w-fit">MENYUSUL</p>
      <h2 className="mt-3 font-display text-2xl font-bold">{label}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm muted">
        Menu ini menunggu analogi detail dari Anda sebelum dibuat. Alur lain (Pengajuan, Approval, Reject) sudah
        berfungsi.
      </p>
    </div>
  );
}
