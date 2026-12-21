"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { formatRupiah, progressSteps } from "@/lib/format";
import { statusLabel, type AppRequest } from "@/lib/types";

type Variant = "gold" | "green" | "red" | "blue" | "violet" | "ghost" | "dark";
type Size = "" | "sm";

export function PressButton({
  variant = "gold",
  size = "",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button type="button" {...rest} className={`btn3d ${variant} ${size} ${className}`}>
      {children}
    </button>
  );
}

/** Tombol Yes / Confirm dengan UI Success Burst. */
export function BurstButton({
  variant = "green",
  size = "",
  className = "",
  children,
  onClick,
  disabled,
  type = "button",
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const [bursting, setBursting] = useState(false);
  const [seed, setSeed] = useState(0);
  function fire() {
    if (disabled) return;
    setBursting(false);
    setSeed((s) => s + 1);
    requestAnimationFrame(() => setBursting(true));
    window.setTimeout(() => setBursting(false), 680);
    onClick?.();
  }
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={fire}
      className={`btn3d burst-btn ${variant} ${size} ${bursting ? "bursting" : ""} ${className}`}
    >
      {bursting ? (
        <>
          <span className="burst-ring" aria-hidden="true" />
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((a) => (
            <span
              key={`${seed}-${a}`}
              className="burst-dot"
              style={{ ["--a" as string]: `${a}deg` }}
              aria-hidden="true"
            />
          ))}
        </>
      ) : null}
      {children}
    </button>
  );
}

/** Tombol destruktif: tahan untuk mengisi penuh; lepas sebelum penuh = kembali kosong. */
export function HoldButton({
  children,
  onComplete,
  holdMs = 900,
  className = "",
  disabled,
  doneLabel = "Terhapus",
}: {
  children: ReactNode;
  onComplete: () => void;
  holdMs?: number;
  className?: string;
  disabled?: boolean;
  doneLabel?: string;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const raf = useRef<number | null>(null);
  const start = useRef(0);
  const completeRef = useRef(false);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setHolding(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  function drain(from: number) {
    const t0 = performance.now();
    const dur = 320 * Math.max(0.2, from);
    const tick = (now: number) => {
      const p = Math.max(0, from * (1 - (now - t0) / dur));
      setProgress(p);
      if (p > 0) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  function begin() {
    if (disabled || completeRef.current) return;
    stop();
    setHolding(true);
    start.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start.current) / holdMs);
      setProgress(p);
      if (p >= 1) {
        completeRef.current = true;
        stop();
        setProgress(0);
        onComplete();
        window.setTimeout(() => {
          completeRef.current = false;
        }, 700);
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  function end() {
    if (!holding) return;
    stop();
    if (progress > 0 && !completeRef.current) drain(progress);
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={begin}
      onPointerUp={end}
      onPointerLeave={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
      className={`btn3d red hold-btn ${holding ? "holding" : ""} ${className}`}
      aria-label="Tahan tombol untuk menghapus"
    >
      <span className="hold-fill" style={{ width: `${Math.round(progress * 100)}%` }} aria-hidden="true" />
      {progress > 0.95 ? doneLabel : children}
    </button>
  );
}

/** Tombol Approve yang berputar menjadi tanda centang lalu kembali semula. */
export function ApproveFlipButton({
  label = "Approve",
  onApprove,
  className = "",
  size = "sm",
}: {
  label?: string;
  onApprove: () => void | Promise<void>;
  className?: string;
  size?: Size;
}) {
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  async function handle() {
    if (busy) return;
    setBusy(true);
    setFlipped(true);
    try {
      await onApprove();
    } finally {
      timer.current = window.setTimeout(() => {
        setFlipped(false);
        setBusy(false);
      }, 1000);
    }
  }

  return (
    <button
      type="button"
      onClick={handle}
      disabled={busy}
      className={`btn3d green flip-btn ${size} ${className}`}
      aria-label={label}
    >
      <span className="flip-inner">
        <span className="flip-face">✓ {label}</span>
        <span className="flip-check">✔</span>
      </span>
    </button>
  );
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    const cur = (document.documentElement.dataset.theme as "dark" | "light" | undefined) ?? "dark";
    setTheme(cur === "light" ? "light" : "dark");
  }, []);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("asnet-theme", next);
    } catch {
      // abaikan
    }
  }
  return (
    <button type="button" onClick={toggle} className="btn3d ghost sm" aria-label="Ganti tema terang / gelap">
      {theme === "dark" ? "☀️ Bright" : "🌙 Dark"}
    </button>
  );
}

export function Avatar({ nama, size = 8 }: { nama: string; size?: number }) {
  const initials =
    nama
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";
  return (
    <span
      className={`flex h-${size} w-${size} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-soft to-gold-deep font-display text-[10px] font-bold text-ink`}
      style={{ width: size * 4, height: size * 4 }}
    >
      {initials}
    </span>
  );
}

/** Nominal rupiah yang tersembunyi; klik ikon mata untuk menampilkan. */
export function HiddenMoney({ value, defaultHidden = true }: { value: number; defaultHidden?: boolean }) {
  const [hidden, setHidden] = useState(defaultHidden);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <button
        type="button"
        onClick={() => setHidden((h) => !h)}
        aria-label={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"}
        title={hidden ? "Tampilkan nominal" : "Sembunyikan nominal"}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors"
        style={{ borderColor: "var(--line)", color: "var(--muted)" }}
      >
        {hidden ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.4 10.4 0 0112 5c5 0 9 4.5 10 7a11.5 11.5 0 01-2.4 3.5M6.2 6.2A12 12 0 002 12c1 2.5 5 7 10 7 1.5 0 2.9-.4 4.1-1" />
          </svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7s-9-4.5-10-7z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
      <span className={hidden ? "tracking-[0.18em]" : ""}>{hidden ? "••••••" : formatRupiah(value)}</span>
    </span>
  );
}

export function ProgressIndicators({ request }: { request: Pick<AppRequest, "status" | "rejectedBy"> }) {
  const steps = progressSteps(request);
  return (
    <div className="progress-steps" aria-label={`Status: ${statusLabel(request)}`}>
      {steps.map((s, i) => (
        <span key={s.label} className="inline-flex items-center gap-1">
          {i > 0 ? <span className="progress-sep" aria-hidden="true" /> : null}
          <span className={`progress-step ${s.state}`} title={s.label}>
            <span className="dot" aria-hidden="true">
              {s.state === "done" ? "✓" : s.state === "error" ? "✕" : i + 1}
            </span>
            {s.label}
          </span>
        </span>
      ))}
    </div>
  );
}

/** Two-tier side panel + overlay untuk konfirmasi aksi. */
export function ConfirmDialog({
  open,
  question,
  hint,
  confirmLabel,
  tone,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  question: string;
  hint?: string;
  confirmLabel: string;
  tone: "approve" | "reject" | "resubmit";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  const variant: Variant = tone === "approve" ? "green" : tone === "reject" ? "red" : "gold";
  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="panel-solid h-full w-full max-w-md overflow-y-auto p-6 sm:p-8"
        style={{ borderRadius: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-[10px] font-semibold tracking-[0.2em] uppercase" style={{ color: "var(--soft)" }}>
          Konfirmasi
        </p>
        <h3 className="mt-2 font-display text-2xl leading-snug font-bold">“{question}”</h3>
        {hint ? <p className="mt-2 text-xs muted">{hint}</p> : null}
        <div className="mt-7 grid gap-3">
          <BurstButton variant={variant} onClick={onConfirm} disabled={busy} className="w-full justify-center py-3 text-sm">
            {busy ? "Memproses…" : `✔ ${confirmLabel}`}
          </BurstButton>
          <PressButton variant="ghost" onClick={onCancel} disabled={busy} className="w-full justify-center py-3 text-sm">
            No, I don&apos;t
          </PressButton>
        </div>
      </div>
    </div>
  );
}

/** Navigation drawer dari samping + overlay. */
export function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`panel-solid h-full w-full ${maxWidth} overflow-y-auto p-5 sm:p-6`}
        style={{ borderRadius: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold">{title}</h3>
            {subtitle ? <p className="mt-1 text-xs muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn3d ghost sm"
            aria-label="Tutup panel"
          >
            ✕
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ message, tone = "info" }: { message: string | null; tone?: "info" | "error" | "ok" }) {
  if (!message) return null;
  const color =
    tone === "error"
      ? "border-red-400/40 bg-red-400/10 text-red-300"
      : tone === "ok"
        ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
        : "border-gold/30 bg-gold/10 tx-gold";
  return (
    <p role="status" className={`mt-3 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${color}`}>
      {message}
    </p>
  );
}
