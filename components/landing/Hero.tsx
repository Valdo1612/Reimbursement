import Link from "next/link";
import RevealText from "@/components/RevealText";

const liveItems = [
  {
    no: "RBS-2026-014",
    name: "Budi Saputera",
    category: "Reimburse",
    amount: "Rp 12.500.000",
    status: "Menunggu Approval HRD",
    dot: "bg-amber-400",
    badge: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
  },
  {
    no: "BGT-2026-004",
    name: "Maya Putri",
    category: "Budgeting",
    amount: "Rp 15.000.000",
    status: "Disetujui HRD — menunggu Finance",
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

export default function Hero() {
  return (
    <section className="relative flex min-h-screen items-center px-4 pt-32 pb-20 sm:px-6">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-14 lg:grid-cols-[1.08fr_0.92fr]">
        <div>
          <span className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs text-gold-soft">
            <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-gold" />
            PT. Usaha Adi Sanggoro (ASNET)
          </span>

          <RevealText
            as="h1"
            text="Reimburse & Budgeting, Rapi dan Realtime."
            accent={[0, 2, 5]}
            stagger={0.09}
            start="top 98%"
            className="mt-6 font-display text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-6xl"
          />

          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/65 sm:text-lg">
            Satu tempat untuk mengajukan, menyetujui, dan memantau reimburse serta budgeting.
            Setiap perubahan status langsung terlihat di dashboard Anda.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/sign-in" className="btn-gold">
              Masuk ke Aplikasi
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link href="/dashboard" className="btn-ghost">
              Coba Trial (Tanpa Database)
            </Link>
          </div>

          <p className="mt-5 inline-flex items-center gap-2 text-xs text-white/45">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="7" y="2" width="10" height="20" rx="2.5" />
              <path d="M11 18h2" strokeLinecap="round" />
            </svg>
            Bisa dipasang di HP sebagai aplikasi (PWA) — tanpa unduh dari toko aplikasi.
          </p>

          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-3">
            {[
              { k: "4", v: "Peran pengguna" },
              { k: "2", v: "Jenis pengajuan" },
              { k: "Live", v: "Update status" },
            ].map((s) => (
              <div key={s.v} className="glass rounded-2xl px-4 py-4">
                <dt className="font-display text-2xl font-bold text-gold-soft">{s.k}</dt>
                <dd className="mt-1 text-xs text-white/50">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Panel pratinjau status live */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-[3rem] bg-gold/15 blur-3xl"
          />
          <div className="glass-strong animate-float relative rounded-[2rem] p-5 shadow-[0_40px_90px_-40px_rgba(246,181,30,0.55)] sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] tracking-[0.2em] text-white/40 uppercase">Dashboard</p>
                <p className="mt-1 font-display text-lg font-semibold">Status Pengajuan</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full bg-gold/10 px-3 py-1 text-[11px] font-semibold text-gold-soft ring-1 ring-gold/30">
                <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-gold" />
                LIVE
              </span>
            </div>

            <ul className="mt-5 space-y-3">
              {liveItems.map((item) => (
                <li
                  key={item.no}
                  className="rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-colors hover:border-gold/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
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
                    className={`mt-3 inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] ring-1 ${item.badge}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-5 text-center text-[11px] text-white/40">
              Angka dan status diperbarui otomatis setiap ada approval.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
