"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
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

export type GlassOption = { value: string; label: ReactNode; disabled?: boolean };

/**
 * Dropdown pilihan bergaya Glassmorphism (pengganti <select> native).
 * Panel opsi dirender lewat portal dengan posisi fixed, sehingga tidak terpotong
 * oleh panel/modal yang scroll.
 */
export function GlassSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = "Pilih…",
  ariaLabel,
  compact = false,
  disabled = false,
  className = "",
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: GlassOption[];
  placeholder?: string;
  ariaLabel?: string;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const uid = useId();
  const listId = `${uid}-list`;

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const below = vh - r.bottom - 10;
    const above = r.top - 10;
    const up = below < 190 && above > below;
    const width = Math.min(Math.max(r.width, 180), vw - 16);
    const left = Math.max(8, Math.min(r.left, vw - width - 8));
    if (up) {
      const maxHeight = Math.max(150, Math.min(360, above - 6));
      setPos({ left, width, bottom: vh - r.top + 6, maxHeight });
    } else {
      const maxHeight = Math.max(150, Math.min(360, below - 6));
      setPos({ left, width, top: r.bottom + 6, maxHeight });
    }
  }, []);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (btnRef.current?.contains(t) || listRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onMove = (e: Event) => {
      // Scroll di dalam panel pilihan sendiri (scroll up/down daftar) JANGAN menutup panel.
      const t = e.target;
      if (t instanceof Node && (listRef.current?.contains(t) || btnRef.current?.contains(t))) return;
      // Halaman / modal di belakang digulir: ikuti posisi tombol agar panel tidak salah tempat.
      const el = btnRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) {
        close();
        return;
      }
      place();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, close, place]);

  function openPanel() {
    if (disabled) return;
    place();
    const firstEnabled = options.findIndex((o) => !o.disabled);
    setActive(selectedIndex >= 0 ? selectedIndex : firstEnabled);
    setOpen(true);
  }

  // Opsi aktif selalu ikut terlihat saat navigasi keyboard maupun saat panel dibuka.
  useEffect(() => {
    if (!open || active < 0) return;
    const el = document.getElementById(`${uid}-opt-${active}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [open, active, uid]);

  function choose(o: GlassOption) {
    if (o.disabled) return;
    onChange(o.value);
    setOpen(false);
    btnRef.current?.focus();
  }

  function move(delta: number) {
    if (options.length === 0) return;
    setActive((cur) => {
      let next = cur;
      for (let i = 0; i < options.length; i++) {
        next = (next + delta + options.length) % options.length;
        if (!options[next]?.disabled) return next;
      }
      return cur;
    });
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openPanel();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(options.findIndex((o) => !o.disabled));
    } else if (e.key === "End") {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i]?.disabled) {
          setActive(i);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (active >= 0 && options[active]) choose(options[active]);
    } else if (e.key === "Tab") {
      close();
    }
  }

  return (
    <div className={`glass-select ${className}`}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={btnRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-activedescendant={open && active >= 0 ? `${uid}-opt-${active}` : undefined}
        onClick={() => (open ? close() : openPanel())}
        onKeyDown={onKeyDown}
        className={`glass-select-trigger ${compact ? "glass-select-compact" : ""} ${open ? "is-open" : ""}`}
      >
        <span className={selected ? "glass-select-value" : "glass-select-placeholder"}>
          {selected ? selected.label : placeholder}
        </span>
        <span className="glass-select-chevron" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              tabIndex={-1}
              className="glass-select-panel"
              onWheel={(e) => e.stopPropagation()}
              style={{
                left: pos.left,
                width: pos.width,
                maxHeight: pos.maxHeight,
                ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }),
              }}
            >
              {options.length === 0 ? (
                <p className="px-3 py-2 text-xs opacity-60">Tidak ada pilihan.</p>
              ) : (
                options.map((o, i) => (
                  <div
                    key={o.value}
                    id={`${uid}-opt-${i}`}
                    role="option"
                    aria-selected={o.value === value}
                    aria-disabled={o.disabled || undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => {
                      if (!o.disabled) setActive(i);
                    }}
                    onClick={() => choose(o)}
                    className={`glass-select-option ${o.value === value ? "is-selected" : ""} ${i === active ? "is-active" : ""} ${o.disabled ? "is-disabled" : ""}`}
                  >
                    <span className="glass-select-option-label">{o.label}</span>
                    {o.value === value ? (
                      <span className="glass-select-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </div>
                ))
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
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

export function ProgressIndicators({ request }: { request: Pick<AppRequest, "status" | "rejectedBy" | "kategori"> }) {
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
  confirmDisabled,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  question: string;
  hint?: string;
  confirmLabel: string;
  tone: "approve" | "reject" | "resubmit";
  busy?: boolean;
  confirmDisabled?: boolean;
  children?: ReactNode;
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
        {children ? <div className="mt-4">{children}</div> : null}
        <div className="mt-7 grid gap-3">
          <BurstButton variant={variant} onClick={onConfirm} disabled={busy || confirmDisabled} className="w-full justify-center py-3 text-sm">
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
