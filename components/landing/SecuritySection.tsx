import Link from "next/link";
import MotionCard from "@/components/MotionCard";
import RevealText from "@/components/RevealText";

const items = [
  {
    title: "Login aman",
    text: "Autentikasi ditangani Clerk. Password tidak disimpan di database aplikasi.",
  },
  {
    title: "Update langsung",
    text: "Perubahan status dari HRD atau Finance langsung tampil di dashboard pekerja.",
  },
  {
    title: "Rahasia di server",
    text: "Kunci API hanya tersimpan di environment server dan tidak pernah dikirim ke browser.",
  },
];

export default function SecuritySection() {
  return (
    <section id="keamanan" className="relative scroll-mt-28 px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="glass-strong relative overflow-hidden rounded-[2.5rem] px-6 py-12 sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 -right-24 h-80 w-80 rounded-full bg-gold/20 blur-3xl"
          />
          <div className="relative grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <span className="eyebrow">
                <span className="h-px w-6 bg-gold/60" />
                Keamanan
              </span>
              <RevealText
                as="h2"
                text="Aman sejak dari halaman login."
                accent={[5]}
                className="mt-4 font-display text-3xl leading-tight font-bold tracking-tight sm:text-4xl"
              />
              <p className="mt-4 max-w-md text-white/60">
                Setiap permintaan data diperiksa di server. Pengguna hanya bisa melihat dan
                mengubah data sesuai perannya.
              </p>
              <Link href="/sign-in" className="btn-gold mt-8">
                Masuk ke Aplikasi
              </Link>
            </div>

            <div className="grid gap-4">
              {items.map((it, i) => (
                <MotionCard key={it.title} delay={i * 0.08} lift={4} className="p-5">
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold ring-1 ring-gold/25">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M12 3l7 3v6c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6l7-3z" strokeLinejoin="round" />
                        <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <div>
                      <h3 className="font-display text-base font-semibold">{it.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-white/60">{it.text}</p>
                    </div>
                  </div>
                </MotionCard>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
