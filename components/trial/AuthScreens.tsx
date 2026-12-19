"use client";

import Link from "next/link";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  FINANCE_DIVISION,
  HRD_DIVISION,
  needsSignature,
  roleLabel,
  type Role,
  type TrialUser,
} from "@/lib/demo";

export type SignUpPayload = {
  nama: string;
  username: string;
  email: string;
  division: string;
  password: string;
  signatureName?: string;
  financeSameAsHRD: boolean | null;
  role: Role;
};

function ErrorText({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="mt-1.5 text-xs text-red-300">{msg}</p>;
}

// ---------------------------------------------------------------------------
// Sign In (mode trial)
// ---------------------------------------------------------------------------

export function SignInScreen({
  users,
  onSignIn,
  onQuickLogin,
  onGoSignUp,
}: {
  users: TrialUser[];
  onSignIn: (identifier: string, password: string) => string | null;
  onQuickLogin: (username: string) => void;
  onGoSignUp: () => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(onSignIn(identifier, password));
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

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button type="submit" className="btn-gold">
              Sign In
            </button>
            <button
              type="button"
              onClick={onGoSignUp}
              className="btn-ghost flex-col gap-0 text-center leading-tight"
            >
              <span>Sign Up</span>
              <span className="text-[10px] font-normal opacity-70">Create a New Account</span>
            </button>
          </div>

          <p className="rounded-xl border border-gold/15 bg-gold/[0.05] px-3 py-2.5 text-center text-[11px] leading-relaxed text-white/50">
            Mode trial: akun contoh di bawah bisa langsung dipakai. Data hanya ada di memori
            browser — tidak memakai Clerk, Convex, Neon, atau penyimpanan.
          </p>
        </form>

        <div className="glass mt-4 rounded-2xl p-4">
          <p className="text-[11px] tracking-[0.18em] text-white/40 uppercase">
            Akun demo — klik untuk masuk
          </p>
          <div className="mt-3 grid gap-2">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onQuickLogin(u.username)}
                className="flex items-center justify-between gap-3 rounded-xl border border-gold/10 bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-gold/45"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-white/85">{u.nama}</span>
                  <span className="block truncate text-[11px] text-white/40">@{u.username}</span>
                </span>
                <span className="shrink-0 rounded-full bg-gold/10 px-2.5 py-1 text-[10px] font-semibold text-gold-soft ring-1 ring-gold/25">
                  {roleLabel[u.role]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-white/45">
          <Link href="/" className="transition-colors hover:text-gold-soft">
            ← Kembali ke beranda
          </Link>
        </p>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Sign Up (mode trial)
// ---------------------------------------------------------------------------

export function SignUpScreen({
  divisions,
  onCreate,
  onCancel,
  onGoSignIn,
}: {
  divisions: string[];
  onCreate: (payload: SignUpPayload) => string | null;
  onCancel: () => void;
  onGoSignIn: () => void;
}) {
  const [nama, setNama] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [division, setDivision] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [signatureName, setSignatureName] = useState<string | undefined>(undefined);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [ask, setAsk] = useState<SignUpPayload | null>(null);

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
    const file = e.target.files?.[0];
    clearError("signature");
    if (!file) {
      setSignatureName(undefined);
      setSignaturePreview(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      setErrors((prev) => ({ ...prev, signature: "Tanda tangan harus berupa gambar (PNG/JPG)." }));
      e.target.value = "";
      setSignatureName(undefined);
      setSignaturePreview(null);
      return;
    }
    setSignatureName(file.name);
    setSignaturePreview(URL.createObjectURL(file));
  }

  function finish(payload: SignUpPayload) {
    setAsk(null);
    const msg = onCreate(payload);
    if (msg) setFormError(msg);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const errs: Record<string, string> = {};
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();

    if (!cleanUsername) errs.username = "Username wajib diisi.";
    else if (/\s/.test(cleanUsername)) errs.username = "Username tidak boleh mengandung spasi.";

    if (!cleanEmail) errs.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) errs.email = "Format email tidak valid.";

    if (!division) errs.division = "Pilih Divisi/Departement.";

    if (sigRequired && !signatureName) {
      errs.signature = "Tanda tangan wajib diunggah untuk Divisi Human Resource [HRD] atau Finance.";
    }

    if (!password) {
      errs.password = "Password wajib diisi.";
    } else if (!/^[A-Z]/.test(password)) {
      errs.password = "Password harus diawali huruf kapital.";
    } else if (!/[!@#$%^&*.,><?]/.test(password)) {
      errs.password = "Password harus berisi tanda baca (!@#$%^&*.,><?)";
    }

    if (!confirm) errs.confirm = "Tulis ulang password anda.";
    else if (confirm !== password) errs.confirm = "Password tidak sama.";

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload: SignUpPayload = {
      nama: nama.trim(),
      username: cleanUsername,
      email: cleanEmail,
      division,
      password,
      signatureName,
      financeSameAsHRD: null,
      role: division === HRD_DIVISION ? "hrd" : "pekerja",
    };

    // Khusus Divisi Finance: tanyakan dulu apakah user ini tim Finance yang mengurus keuangan.
    if (division === FINANCE_DIVISION) {
      setAsk(payload);
      return;
    }

    finish(payload);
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
            <select
              id="division"
              name="division"
              className="field [&>option]:bg-ink-2 [&>option]:text-white"
              value={division}
              onChange={(e) => {
                setDivision(e.target.value);
                clearError("division");
                clearError("signature");
              }}
            >
              <option value="">Pilih Divisi/Departement</option>
              {divisions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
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
                Wajib untuk Divisi Human Resource [HRD] dan Finance. Format gambar (PNG/JPG).
              </p>
              {signaturePreview ? (
                <img
                  src={signaturePreview}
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
              placeholder="Harus diawali huruf kapital dan berisi tanda baca (!@#$%^&*.,><?)"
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
            <button type="submit" className="btn-gold">
              Create
            </button>
            <button type="button" onClick={onCancel} className="btn-ghost">
              Cancel
            </button>
          </div>

          <p className="rounded-xl border border-gold/15 bg-gold/[0.05] px-3 py-2.5 text-center text-[11px] leading-relaxed text-white/50">
            Mode trial: akun baru hanya tersimpan di memori browser dan hilang saat halaman dimuat
            ulang. Tidak memakai Clerk, Convex, Neon, atau penyimpanan.
          </p>
        </form>

        <p className="mt-6 text-center text-xs text-white/45">
          <button
            type="button"
            onClick={onGoSignIn}
            className="transition-colors hover:text-gold-soft"
          >
            ← Sudah punya akun? Sign In
          </button>
        </p>
      </div>

      {ask ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-question"
        >
          <div className="glass-strong w-full max-w-xl rounded-3xl p-6 text-center shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-8">
            <p
              id="finance-question"
              className="font-display text-2xl leading-snug font-bold text-gold-soft sm:text-3xl"
            >
              Apakah anda seorang Finance yang sama dengan HRD dalam mengurus atau mengembalikan
              keuangan User ?
            </p>
            <div className="mt-7 grid grid-cols-2 gap-3">
              <button
                type="button"
                className="btn-gold"
                onClick={() => finish({ ...ask, financeSameAsHRD: true, role: "finance" })}
              >
                Ya
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => finish({ ...ask, financeSameAsHRD: false, role: "pekerja" })}
              >
                Tidak
              </button>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-white/45">
              Ya = tampilan menu Finance. Tidak = tampilan menu Pekerja. Super Admin tetap dapat
              mengubah akses ini nanti.
            </p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
