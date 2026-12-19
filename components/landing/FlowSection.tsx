import MotionCard from "@/components/MotionCard";
import RevealText from "@/components/RevealText";

const steps = [
  {
    no: "01",
    title: "Pengajuan",
    text: "Pekerja memilih Reimburse atau Budgeting, mengisi jenis pengeluaran, deskripsi, jumlah, dan nominal.",
    tag: "Pekerja",
  },
  {
    no: "02",
    title: "Approval HRD",
    text: "HRD memeriksa kelengkapan dan kewajaran pengajuan. Jika setuju, pengajuan lanjut ke Finance.",
    tag: "HRD",
  },
  {
    no: "03",
    title: "Approval Finance",
    text: "Finance memeriksa dan menyetujui pembayaran. Status menjadi Disetujui dan siap dibayar.",
    tag: "Finance",
  },
  {
    no: "04",
    title: "Bukti Transfer",
    text: "Setelah dana ditransfer, HRD atau Finance mengunggah bukti transfer dalam format PDF.",
    tag: "HRD / Finance",
  },
  {
    no: "05",
    title: "Selesai",
    text: "Pengajuan pindah ke Pengajuan Selesai. Riwayat lengkap tampil di dashboard pekerja.",
    tag: "Pekerja",
  },
  {
    no: "06",
    title: "Ditolak",
    text: "Jika ditolak HRD, Finance, atau Super Admin, pengajuan masuk ke Pengajuan di Tolak.",
    tag: "Otomatis",
    danger: true,
  },
];

export default function FlowSection() {
  return (
    <section id="alur" className="relative scroll-mt-28 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <span className="eyebrow">
            <span className="h-px w-6 bg-gold/60" />
            Alur Pengajuan
          </span>
          <RevealText
            as="h2"
            text="Dari pengajuan sampai selesai, dalam satu alur yang jelas."
            accent={[7, 8]}
            className="mt-4 font-display text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl"
          />
          <p className="mt-4 text-white/60">
            Setiap langkah memperbarui status di dashboard pekerja secara langsung.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((s, i) => (
            <MotionCard key={s.no} delay={i * 0.07} className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`font-display text-4xl font-bold ${
                    s.danger ? "text-red-400/70" : "text-gold"
                  }`}
                >
                  {s.no}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${
                    s.danger
                      ? "bg-red-400/10 text-red-300 ring-red-400/25"
                      : "bg-gold/10 text-gold-soft ring-gold/25"
                  }`}
                >
                  {s.tag}
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{s.text}</p>
            </MotionCard>
          ))}
        </div>
      </div>
    </section>
  );
}
