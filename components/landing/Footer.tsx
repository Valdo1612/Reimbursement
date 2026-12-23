import Link from "next/link";
import RevealText from "@/components/RevealText";

export default function Footer() {
  return (
    <footer className="relative px-4 pb-10 sm:px-6">
      {/* Ajakan mulai */}
      <div className="mx-auto max-w-6xl">
        <div className="glass-strong relative overflow-hidden rounded-[2.5rem] px-6 py-14 text-center sm:px-12 sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -bottom-40 mx-auto h-80 w-[80%] rounded-full bg-gold/25 blur-3xl"
          />
          <div className="relative">
            <span className="eyebrow">Mulai Sekarang</span>
            <RevealText
              as="h2"
              text="Siap mengajukan reimburse pertama Anda?"
              accent={[1, 2]}
              className="mx-auto mt-4 max-w-2xl font-display text-3xl leading-tight font-bold tracking-tight sm:text-4xl lg:text-5xl"
            />
            <p className="mx-auto mt-4 max-w-lg text-white/60">
              Masuk dengan akun Anda, atau buat akun baru bila belum terdaftar.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/sign-in" className="btn-gold">
                Masuk
              </Link>
              <Link href="/sign-up" className="btn-ghost">
                Buat Akun
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-10 flex max-w-6xl flex-col items-center justify-between gap-4 border-t border-gold/10 pt-8 text-xs text-white/45 sm:flex-row">
        <div className="flex items-center gap-3">
          <img
            src="/icon-asnet.png"
            alt="Logo ASNET"
            width={28}
            height={28}
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-gold/25"
          />
          <span>© 2026 PT. Usaha Adi Sanggoro (ASNET) · www.as.net.id</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#alur" className="transition-colors hover:text-gold-soft">
            Alur
          </a>
          <a href="#peran" className="transition-colors hover:text-gold-soft">
            Peran
          </a>
          <a href="#keamanan" className="transition-colors hover:text-gold-soft">
            Keamanan
          </a>
        </div>
      </div>

      <p className="mt-6 text-center text-xs font-medium tracking-wide text-gold-soft/70">
        Build by -Pane-
      </p>
    </footer>
  );
}
