"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import RevealText from "@/components/RevealText";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const liveItems = [
  {
    no: "RBS-2026-014",
    name: "Budi Saputera",
    category: "Reimburse",
    amount: "Rp 12.500.000",
    status: "Menunggu Approval",
    dot: "bg-amber-400",
    badge: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
  },
  {
    no: "BGT-2026-004",
    name: "Maya Putri",
    category: "Budgeting",
    amount: "Rp 15.000.000",
    status: "Disetujui — siap dibayar",
    dot: "bg-sky-400",
    badge: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  },
  {
    no: "RBS-2026-009",
    name: "Siti Aminah",
    category: "Reimburse",
    amount: "Rp 8.000.000",
    status: "Bukti transfer terunggah — Selesai",
    dot: "bg-emerald-400",
    badge: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
  },
];

const stats = [
  { k: "3", v: "Peran pengguna" },
  { k: "2", v: "Jenis pengajuan" },
  { k: "Live", v: "Update status" },
];

/** Bentuk kaca melayang, diadaptasi dari HeroGeometric (21st.dev / @uniquesonu). */
function ElegantShape({
  className = "",
  delay = 0,
  width = 400,
  height = 100,
  rotate = 0,
  gradient = "from-[#f6b51e]/15",
}: {
  className?: string;
  delay?: number;
  width?: number;
  height?: number;
  rotate?: number;
  gradient?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      className={`absolute ${className}`}
      initial={reduce ? false : { opacity: 0, y: -150, rotate: rotate - 15 }}
      animate={{ opacity: 1, y: 0, rotate }}
      transition={
        reduce
          ? { duration: 0 }
          : {
              duration: 2.4,
              delay,
              ease: [0.23, 0.86, 0.39, 0.96],
              opacity: { duration: 1.2 },
            }
      }
    >
      <motion.div
        animate={reduce ? { y: 0 } : { y: [0, 15, 0] }}
        transition={
          reduce
            ? { duration: 0 }
            : { duration: 12, repeat: Infinity, ease: "easeInOut" }
        }
        style={{ width, height }}
        className="relative"
      >
        <div
          className={`absolute inset-0 rounded-full border-2 border-gold/20 bg-gradient-to-r to-transparent shadow-[0_8px_32px_0_rgba(246,181,30,0.14)] backdrop-blur-[2px] after:absolute after:inset-0 after:rounded-full after:bg-[radial-gradient(circle_at_50%_50%,rgba(255,217,122,0.22),transparent_70%)] ${gradient}`}
        />
      </motion.div>
    </motion.div>
  );
}

export default function Hero() {
  const reduce = useReducedMotion();

  const enter = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 26 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.8, delay, ease: EASE },
        };

  return (
    <section className="relative isolate flex min-h-screen items-center overflow-hidden px-4 pt-32 pb-20 sm:px-6">
      {/* Bentuk kaca melayang ala HeroGeometric 21st.dev */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <ElegantShape
          delay={0.3}
          width={620}
          height={140}
          rotate={12}
          gradient="from-[#f6b51e]/20"
          className="top-[16%] left-[-16%] md:top-[20%] md:left-[-6%]"
        />
        <ElegantShape
          delay={0.5}
          width={520}
          height={120}
          rotate={-15}
          gradient="from-amber-300/15"
          className="top-[72%] right-[-18%] md:top-[74%] md:right-[-4%]"
        />
        <ElegantShape
          delay={0.4}
          width={320}
          height={80}
          rotate={-8}
          gradient="from-[#ffd97a]/15"
          className="bottom-[4%] left-[2%] md:bottom-[8%] md:left-[8%]"
        />
        <ElegantShape
          delay={0.6}
          width={220}
          height={60}
          rotate={20}
          gradient="from-orange-300/15"
          className="top-[9%] right-[6%] md:top-[14%] md:right-[14%]"
        />
        <ElegantShape
          delay={0.7}
          width={160}
          height={40}
          rotate={-25}
          gradient="from-yellow-200/15"
          className="top-[5%] left-[10%] md:top-[9%] md:left-[20%]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#f6b51e]/[0.05] via-transparent to-amber-500/[0.05] blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl">
        <div className="mx-auto max-w-4xl text-center">
          <motion.span
            {...enter(0.15)}
            className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs text-gold-soft"
          >
            <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-gold" />
            PT. Usaha Adi Sanggoro (ASNET)
          </motion.span>

          <RevealText
            as="h1"
            text="Reimburse & Budgeting, Rapi dan Realtime."
            accent={[0, 2, 5]}
            stagger={0.1}
            start="top 98%"
            className="mt-7 font-display text-4xl leading-[1.06] font-bold tracking-tight sm:text-6xl lg:text-7xl"
          />

          <motion.p
            {...enter(0.45)}
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg"
          >
            Satu tempat untuk mengajukan, menyetujui, dan memantau reimburse serta budgeting.
            Setiap perubahan status langsung terlihat di dashboard Anda.
          </motion.p>

          <motion.div
            {...enter(0.58)}
            className="mt-9 flex flex-wrap items-center justify-center gap-3"
          >
            <Link href="/sign-in" className="btn-gold">
              Masuk ke Aplikasi
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link href="/sign-up" className="btn-ghost">
              Belum punya akun? Buat Akun
            </Link>
          </motion.div>

          <motion.p
            {...enter(0.68)}
            className="mt-5 inline-flex items-center justify-center gap-2 text-xs text-white/45"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="7" y="2" width="10" height="20" rx="2.5" />
              <path d="M11 18h2" strokeLinecap="round" />
            </svg>
            Bisa dipasang di HP sebagai aplikasi - tanpa unduh dari toko aplikasi.
          </motion.p>

          <motion.dl
            {...enter(0.78)}
            className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-3"
          >
            {stats.map((s, i) => (
              <motion.div
                key={s.v}
                whileHover={reduce ? undefined : { y: -4 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="glass rounded-2xl px-4 py-4"
                style={{ transitionDelay: `${i * 40}ms` }}
              >
                <dt className="font-display text-2xl font-bold text-gold-soft">{s.k}</dt>
                <dd className="mt-1 text-xs text-white/50">{s.v}</dd>
              </motion.div>
            ))}
          </motion.dl>
        </div>

        {/* Panel pratinjau status live */}
        <motion.div
          {...(reduce
            ? {}
            : {
                initial: { opacity: 0, y: 48, scale: 0.97 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { duration: 1, delay: 0.85, ease: EASE },
              })}
          className="relative mx-auto mt-14 max-w-5xl"
        >
          <div
            aria-hidden="true"
            className="absolute -inset-4 rounded-[3rem] bg-gold/15 blur-3xl"
          />
          <div className="glass-strong relative rounded-[2rem] p-5 shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-left">
                <p className="text-[11px] tracking-[0.2em] text-white/40 uppercase">Dashboard</p>
                <p className="mt-1 font-display text-lg font-semibold">Status Pengajuan</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full bg-gold/10 px-3 py-1 text-[11px] font-semibold text-gold-soft ring-1 ring-gold/30">
                <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-gold" />
                LIVE
              </span>
            </div>

            <ul className="mt-5 grid gap-3 md:grid-cols-3">
              {liveItems.map((item, i) => (
                <motion.li
                  key={item.no}
                  initial={reduce ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.55, delay: 1.05 + i * 0.1, ease: EASE }}
                  whileHover={reduce ? undefined : { y: -4 }}
                  className="flex flex-col justify-between rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-colors hover:border-gold/35"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-left">
                      <p className="truncate font-display text-sm font-semibold text-white/90">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/45">
                        {item.no} · {item.category}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold text-gold-soft">
                      {item.amount}
                    </p>
                  </div>
                  <span
                    className={`mt-3 inline-flex w-fit items-center gap-2 rounded-full px-2.5 py-1 text-left text-[11px] ring-1 ${item.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />
                    {item.status}
                  </span>
                </motion.li>
              ))}
            </ul>

            <p className="mt-5 text-center text-[11px] text-white/40">
              Angka dan status diperbarui otomatis setiap ada approval.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
