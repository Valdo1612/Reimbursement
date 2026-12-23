"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useClerk } from "@clerk/nextjs";
import { useSignIn as useSignInFuture } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import {
  FINANCE_DIVISION,
  HRD_DIVISION,
  SUPERADMIN_PW_KEY,
  needsSignature,
  type AppUser,
} from "@/lib/types";
import { GlassSelect } from "./Ui";

function ErrorText({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1.5 text-xs text-red-300">{msg}</p>;
}

async function activateTicket(
  signIn: ReturnType<typeof useSignIn>["signIn"],
  setActive: ReturnType<typeof useClerk>["setActive"],
  ticket: string,
): Promise<string | null> {
  if (!signIn) return "Clerk belum siap. Muat ulang halaman.";
  try {
    const res = await signIn.create({ strategy: "ticket", ticket });
    if (res.status === "complete" && res.createdSessionId) {
      await setActive({ session: res.createdSessionId });
      return null;
    }
    return "Login belum lengkap. Coba lagi.";
  } catch (err) {
    const e = err as { errors?: { message?: string }[]; message?: string };
    return e.errors?.[0]?.message || e.message || "Gagal memulai sesi login.";
  }
}

// ---------------------------------------------------------------------------
// Tombol Sign In "dodgy": menghindar lucu saat didekati kursor, lalu bisa ditangkap.
// ---------------------------------------------------------------------------

function DodgySubmitButton({ label, busy }: { label: string; busy: boolean }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const hops = useRef(0);
  const MAX_HOPS = 4;

  function dodge() {
    if (hops.current >= MAX_HOPS) return;
    hops.current += 1;
    const rx = () => (Math.random() > 0.5 ? 1 : -1) * (30 + Math.random() * 55);
    const ry = () => (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 22);
    setPos((p) => ({
      x: Math.max(-110, Math.min(110, p.x + rx())),
      y: Math.max(-34, Math.min(34, p.y + ry())),
    }));
  }

  return (
    <button
      type="submit"
      disabled={busy}
      onMouseEnter={dodge}
      onFocus={() => {
        hops.current = MAX_HOPS;
        setPos({ x: 0, y: 0 });
      }}
      className="btn-gold dodgy-btn relative w-full"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px) rotate(${pos.x * 0.05}deg)` }}
      title="Tombol ini suka menghindar. Kejar terus sampai tertangkap!"
    >
      {busy ? "Memeriksa…" : label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Sign In
// ---------------------------------------------------------------------------

export function SignInScreen() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { setActive } = useClerk();
  const { signIn } = useSignIn();
  const { signIn: futureSignIn } = useSignInFuture();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [checkingGithub, setCheckingGithub] = useState(false);
  const [showPwModal, setShowPwModal] = useState(false);
  const [saPw, setSaPw] = useState("");
  const [saPwConfirm, setSaPwConfirm] = useState("");
  const [saPwError, setSaPwError] = useState<string | null>(null);

  useEffect(() => {
    if (isSignedIn) router.replace("/dashboard");
  }, [isSignedIn, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError("Masukkan password.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = (await res.json()) as { ticket?: string; error?: string };
      if (!res.ok || !data.ticket) {
        setError(data.error || "Login gagal.");
        return;
      }
      const msg = await activateTicket(signIn, setActive, data.ticket);
      if (msg) {
        setError(msg);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function startGithub() {
    setError(null);
    setGhBusy(true);
    try {
      const origin = window.location.origin;
      const res = await futureSignIn.sso({
        strategy: "oauth_github",
        redirectUrl: `${origin}/dashboard`,
        redirectCallbackUrl: `${origin}/sso-callback`,
      });
      const e = res.error as { longMessage?: string; message?: string } | null;
      if (e) {
        window.sessionStorage.removeItem(SUPERADMIN_PW_KEY);
        setError(e.longMessage || e.message || "Login GitHub belum aktif di Clerk.");
        setGhBusy(false);
      }
    } catch (err) {
      window.sessionStorage.removeItem(SUPERADMIN_PW_KEY);
      const e = err as { errors?: { message?: string; longMessage?: string }[]; message?: string };
      setError(
        e.errors?.[0]?.longMessage ||
          e.errors?.[0]?.message ||
          e.message ||
          "Login GitHub belum aktif di Clerk.",
      );
      setGhBusy(false);
    }
  }

  async function handleGithub() {
    if (ghBusy || checkingGithub) return;
    setError(null);
    setCheckingGithub(true);
    let registered = false;
    try {
      const res = await fetch("/api/auth/superadmin", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { registered?: boolean };
        registered = Boolean(data.registered);
      }
    } catch {
      // Anggap belum terdaftar: tampilkan popup password.
    }
    setCheckingGithub(false);
    if (registered) {
      if (!futureSignIn) {
        setError("Clerk belum siap. Muat ulang halaman.");
        return;
      }
      await startGithub();
      return;
    }
    setSaPw("");
    setSaPwConfirm("");
    setSaPwError(null);
    setShowPwModal(true);
  }

  function submitSuperAdminPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaPwError(null);
    if (!saPw) {
      setSaPwError("Password wajib diisi.");
      return;
    }
    if (saPw.length < 8) {
      setSaPwError("Password minimal 8 karakter.");
      return;
    }
    if (saPw !== saPwConfirm) {
      setSaPwError("Password tidak sama.");
      return;
    }
    if (!futureSignIn) {
      setSaPwError("Clerk belum siap. Muat ulang halaman.");
      return;
    }
    window.sessionStorage.setItem(SUPERADMIN_PW_KEY, saPw);
    setShowPwModal(false);
    void startGithub();
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-14">
      <div className="w-full max-w-md">
        <Link href="/" className="mx-auto block w-fit" aria-label="Kembali ke beranda">
          <img
            src="/logo-asnet.jpg"
            alt="ASNET — www.as.net.id"
            className="h-24 w-auto rounded-2xl object-contain ring-1 ring-gold/25"
          />
        </Link>

        <h1 className="mt-6 text-center font-display text-4xl font-bold tracking-tight">Sign In</h1>
        <p className="mt-2 text-center text-sm text-white/55">Reimburse and Budgeting Tools</p>

        <form
          onSubmit={handleSubmit}
          className="glass-strong mt-8 space-y-5 rounded-3xl p-6 shadow-[0_40px_90px_-45px_rgba(246,181,30,0.55)] sm:p-8"
        >
          <div>
            <label htmlFor="identifier" className="mb-2 block text-sm font-medium text-white/80">
              Email or Username
            </label>
            <input
              id="identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              placeholder="you@example.com"
              className="field"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-white/80">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2.5 text-center text-xs text-red-300"
            >
              {error}
            </p>
          ) : null}

          <div className="px-2 pt-2 pb-2">
            <DodgySubmitButton label="Sign In" busy={busy} />
          </div>
          <Link href="/sign-up" className="btn-ghost w-full flex-col gap-0 text-center leading-tight">
            <span>Sign Up</span>
            <span className="text-[10px] font-normal opacity-70">Create a New Account</span>
          </Link>

          <div className="flex flex-col items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleGithub()}
              disabled={ghBusy || checkingGithub}
              aria-label={ghBusy ? "Mengarahkan ke GitHub…" : "Sign in with GitHub (Super Admin)"}
              title="Continue with GitHub"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] text-white/85 transition-colors hover:border-gold/50 hover:bg-gold/10 disabled:opacity-60"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .5a12 12 0 00-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.9 1.3 3.6 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 016 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0012 .5z" />
              </svg>
            </button>
          </div>
        </form>

        <p className="mt-6 text-center text-xs text-white/45">
          <Link href="/" className="transition-colors hover:text-gold-soft">
            ← Kembali ke beranda
          </Link>
        </p>
      </div>

      {showPwModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="superadmin-pw-title"
        >
          <form
            onSubmit={submitSuperAdminPassword}
            className="glass-strong w-full max-w-md rounded-3xl p-6 shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-8"
          >
            <h2 id="superadmin-pw-title" className="text-center font-display text-2xl font-bold tx-gold">
              Daftar Password Super Admin
            </h2>
            <div className="mt-5">
              <label htmlFor="superadmin-password" className="mb-2 block text-sm font-medium text-white/80">
                Password <span className="text-red-400">*</span>
              </label>
              <input
                id="superadmin-password"
                name="superadmin-password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                className="field"
                value={saPw}
                onChange={(e) => {
                  setSaPw(e.target.value);
                  setSaPwError(null);
                }}
              />
            </div>
            <div className="mt-4">
              <label htmlFor="superadmin-password-confirm" className="mb-2 block text-sm font-medium text-white/80">
                Re-Confirm Password <span className="text-red-400">*</span>
              </label>
              <input
                id="superadmin-password-confirm"
                name="superadmin-password-confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Tulis ulang password anda"
                className="field"
                value={saPwConfirm}
                onChange={(e) => {
                  setSaPwConfirm(e.target.value);
                  setSaPwError(null);
                }}
              />
            </div>
            {saPwError ? (
              <p role="alert" className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2.5 text-center text-xs text-red-300">
                {saPwError}
              </p>
            ) : null}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="submit" className="btn-gold" disabled={ghBusy}>
                Lanjut ke GitHub
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={ghBusy}
                onClick={() => setShowPwModal(false)}
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Sign Up
// ---------------------------------------------------------------------------

export function SignUpScreen() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { setActive } = useClerk();
  const { signIn } = useSignIn();

  const [divisions, setDivisions] = useState<string[]>([]);
  const [nama, setNama] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [division, setDivision] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askDivision, setAskDivision] = useState<"finance" | "hrd" | null>(null);

  useEffect(() => {
    if (isSignedIn) router.replace("/dashboard");
  }, [isSignedIn, router]);

  useEffect(() => {
    fetch("/api/divisions")
      .then((r) => r.json())
      .then((d: { divisions?: string[] }) => setDivisions(d.divisions ?? []))
      .catch(() => setDivisions([]));
  }, []);

  const sigRequired = needsSignature(division);

  function clearError(key: string) {
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleSignature(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    clearError("signature");
    if (!file) {
      setSigFile(null);
      setSigPreview(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setErrors((prev) => ({ ...prev, signature: "Tanda tangan harus berupa gambar (PNG/JPG)." }));
      e.target.value = "";
      setSigFile(null);
      setSigPreview(null);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, signature: "Ukuran tanda tangan maksimal 2 MB." }));
      e.target.value = "";
      setSigFile(null);
      setSigPreview(null);
      return;
    }
    setSigFile(file);
    setSigPreview(URL.createObjectURL(file));
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    const u = username.trim();
    const em = email.trim();
    if (!u) errs.username = "Username wajib diisi.";
    else if (/\s/.test(u)) errs.username = "Username tidak boleh mengandung spasi.";
    if (!em) errs.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(em)) errs.email = "Format email tidak valid.";
    if (!division) errs.division = "Pilih Divisi/Departement.";
    if (sigRequired && !sigFile) {
      errs.signature = `Tanda tangan wajib diunggah untuk Divisi ${HRD_DIVISION} atau Finance.`;
    }
    if (!password) errs.password = "Password wajib diisi.";
    else if (password.length < 8) errs.password = "Password minimal 8 karakter.";
    else if (!/^[A-Z]/.test(password)) errs.password = "Password harus diawali huruf kapital.";
    else if (!/[!@#$%^&*.,><?]/.test(password)) errs.password = "Password harus berisi tanda baca (!@#$%^&*.,><?)";
    if (!confirm) errs.confirm = "Tulis ulang password anda.";
    else if (confirm !== password) errs.confirm = "Password tidak sama.";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function finish(financeSameAsHRD: boolean | null) {
    setAskDivision(null);
    setFormError(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("nama", nama.trim());
      fd.set("username", username.trim());
      fd.set("email", email.trim());
      fd.set("division", division);
      fd.set("password", password);
      fd.set("confirm", confirm);
      if (financeSameAsHRD !== null) fd.set("financeSameAsHRD", String(financeSameAsHRD));
      if (sigFile) fd.set("signature", sigFile);

      const res = await fetch("/api/register", { method: "POST", body: fd });
      const data = (await res.json()) as {
        ticket?: string | null;
        emailSent?: boolean;
        emailError?: string;
        error?: string;
      };
      if (!res.ok) {
        setFormError(data.error || "Gagal membuat akun.");
        return;
      }
      if (data.ticket) {
        const msg = await activateTicket(signIn, setActive, data.ticket);
        if (!msg) {
          router.push("/dashboard");
          router.refresh();
          return;
        }
      }
      router.push("/sign-in");
    } catch {
      setFormError("Tidak dapat menghubungi server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;
    if (division === FINANCE_DIVISION) {
      setAskDivision("finance");
      return;
    }
    if (division === HRD_DIVISION) {
      setAskDivision("hrd");
      return;
    }
    void finish(null);
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-14">
      <div className="w-full max-w-lg">
        <Link href="/" className="mx-auto block w-fit" aria-label="Kembali ke beranda">
          <img
            src="/logo-asnet.jpg"
            alt="ASNET — www.as.net.id"
            className="h-20 w-auto rounded-2xl object-contain ring-1 ring-gold/25"
          />
        </Link>

        <h1 className="mt-6 text-center font-display text-4xl font-bold tracking-tight">Sign Up</h1>
        <p className="mt-2 text-center text-sm text-white/55">create a new account</p>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="glass-strong mt-8 space-y-4 rounded-3xl p-6 shadow-[0_40px_90px_-45px_rgba(246,181,30,0.55)] sm:p-8"
        >
          <div>
            <label htmlFor="fullName" className="mb-2 block text-sm font-medium text-white/80">
              Nama Lengkap
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="eg: Budi Saputera"
              className="field"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="username" className="mb-2 block text-sm font-medium text-white/80">
              Username <span className="ml-1 text-red-400">*</span>
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="eg. Budi"
              className="field"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                clearError("username");
              }}
            />
            <ErrorText msg={errors.username} />
          </div>

          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium text-white/80">
              Email <span className="ml-1 text-red-400">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Masukkan email anda"
              className="field"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError("email");
              }}
            />
            <ErrorText msg={errors.email} />
          </div>

          <div>
            <label htmlFor="division" className="mb-2 block text-sm font-medium text-white/80">
              Divisi/Departement <span className="ml-1 text-red-400">*</span>
            </label>
            <GlassSelect
              id="division"
              name="division"
              ariaLabel="Divisi/Departement"
              placeholder="Pilih Divisi/Departement"
              value={division}
              onChange={(v) => {
                setDivision(v);
                clearError("division");
                clearError("signature");
              }}
              options={divisions.map((d) => ({ value: d, label: d }))}
            />
            <ErrorText msg={errors.division} />
          </div>

          {sigRequired ? (
            <div>
              <label htmlFor="signature" className="mb-2 block text-sm font-medium text-white/80">
                Upload Tanda Tangan <span className="ml-1 text-red-400">*</span>
              </label>
              <input
                id="signature"
                name="signature"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="field text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-gold/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-gold-soft"
                onChange={handleSignature}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
                Wajib untuk Divisi {HRD_DIVISION} dan Finance. Format gambar (PNG/JPG).
              </p>
              {sigPreview ? (
                <img
                  src={sigPreview}
                  alt="Pratinjau tanda tangan"
                  className="mt-3 h-24 w-auto rounded-xl bg-white/90 object-contain p-1.5 ring-1 ring-gold/25"
                />
              ) : null}
              <ErrorText msg={errors.signature} />
            </div>
          ) : null}

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-white/80">
              Password <span className="ml-1 text-red-400">*</span>
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Diawali huruf kapital, ada tanda baca (!@#$%^&*.,><?)"
              className="field"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError("password");
              }}
            />
            <ErrorText msg={errors.password} />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-white/80">
              Re-Confirm Password <span className="ml-1 text-red-400">*</span>
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Tulis ulang password anda"
              className="field"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                clearError("confirm");
              }}
            />
            <ErrorText msg={errors.confirm} />
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2.5 text-center text-xs text-red-300"
            >
              {formError}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button type="submit" disabled={busy} className="btn-gold">
              {busy ? "Mendaftarkan…" : "Create"}
            </button>
            <Link href="/sign-in" className="btn-ghost">
              Cancel
            </Link>
          </div>
        </form>

        <p className="mt-6 text-center text-xs text-white/45">
          <Link href="/sign-in" className="transition-colors hover:text-gold-soft">
            ← Sudah punya akun? Sign In
          </Link>
        </p>
      </div>

      {askDivision ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-question"
        >
          <div className="glass-strong w-full max-w-xl rounded-3xl p-6 text-center shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-8">
            <p
              id="finance-question"
              className="font-display text-2xl leading-snug font-extrabold text-gold-soft sm:text-3xl"
            >
              Apakah anda seorang Finance yang sama seperti dengan HRD dalam melakukan Approval dan meng-upload
              file transfer Pekerja yang melakukan pengajuan ?
            </p>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <button
                type="button"
                className="btn-gold"
                disabled={busy}
                onClick={() => void finish(true)}
              >
                Ya
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={busy}
                onClick={() => void finish(false)}
              >
                Tidak
              </button>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-white/45">
              {askDivision === "hrd"
                ? "Ya = tampilan menu HRD & Finance. Tidak = tampilan menu HRD."
                : "Ya = tampilan menu Finance. Tidak = tampilan menu Pekerja."}{" "}
              Super Admin tetap dapat mengubah akses ini nanti.
            </p>
          </div>
        </div>
      ) : null}

      {busy ? (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/50 text-sm text-white/80 backdrop-blur-sm">
          Membuat akun dan mengirim email…
        </div>
      ) : null}
    </main>
  );
}

export type { AppUser };
