import MotionCard from "@/components/MotionCard";
import RevealText from "@/components/RevealText";

const roles = [
  {
    initial: "SA",
    role: "Super Admin",
    desc: "Memantau seluruh pengajuan reimburse dan budgeting.",
    menus: ["Home", "Account", "Request List", "Pending List"],
  },
  {
    initial: "FN",
    role: "Finance",
    desc: "Meninjau pengajuan, menyetujui pembayaran, dan mengunggah bukti transfer.",
    menus: ["Pengajuan", "Approval", "Reject", "Upload Bukti Transfer", "Selesai"],
  },
  {
    initial: "HR",
    role: "HRD",
    desc: "Membuat pengajuan, menyetujui, atau menolak pengajuan pekerja.",
    menus: ["Pengajuan", "Approval", "Reject", "Upload Bukti Transfer", "Selesai"],
  },
  {
    initial: "PK",
    role: "Pekerja",
    desc: "Mengajukan reimburse atau budgeting dan memantau statusnya.",
    menus: ["Pengajuan", "Pengajuan di Terima", "Pengajuan Selesai", "Pengajuan di Tolak"],
  },
];

export default function RolesSection() {
  return (
    <section id="peran" className="relative scroll-mt-28 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <span className="eyebrow">
            <span className="h-px w-6 bg-gold/60" />
            Peran Pengguna
          </span>
          <RevealText
            as="h2"
            text="Satu aplikasi, menu berbeda untuk setiap peran."
            accent={[3, 4]}
            className="mt-4 font-display text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl"
          />
          <p className="mt-4 text-white/60">
            Hak akses dan menu mengikuti peran akun yang login.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((r, i) => (
            <MotionCard key={r.role} delay={i * 0.08} className="p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-gold-soft to-gold-deep font-display text-sm font-bold text-ink shadow-[0_10px_24px_-10px_rgba(246,181,30,0.8)]">
                {r.initial}
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold text-gold-soft">{r.role}</h3>
              <p className="mt-2 min-h-[60px] text-sm leading-relaxed text-white/60">{r.desc}</p>
              <ul className="mt-4 space-y-2 border-t border-gold/10 pt-4">
                {r.menus.map((m) => (
                  <li key={m} className="flex items-center gap-2 text-[13px] text-white/70">
                    <span className="h-1 w-1 rounded-full bg-gold" />
                    {m}
                  </li>
                ))}
              </ul>
            </MotionCard>
          ))}
        </div>
      </div>
    </section>
  );
}
