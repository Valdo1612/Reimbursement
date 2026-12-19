import Link from "next/link";

const links = [
  { href: "#alur", label: "Alur" },
  { href: "#peran", label: "Peran" },
  { href: "#keamanan", label: "Keamanan" },
];

export default function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
        <div className="glass-strong flex items-center justify-between gap-4 rounded-2xl px-4 py-3 shadow-[0_18px_50px_-24px_rgba(246,181,30,0.45)]">
          <Link href="/" className="flex items-center gap-3" aria-label="ASNET — Beranda">
            <img
              src="/icon-asnet.png"
              alt="Logo ASNET"
              width={38}
              height={38}
              className="h-[38px] w-[38px] rounded-xl object-cover ring-1 ring-gold/35"
            />
            <span className="leading-tight">
              <span className="block font-display text-sm font-bold tracking-[0.2em] text-gold-soft">
                ASNET
              </span>
              <span className="block text-[10px] tracking-wide text-white/50">
                Reimburse &amp; Budgeting
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm text-white/70 md:flex" aria-label="Navigasi utama">
            {links.map((l) => (
              <a key={l.href} href={l.href} className="transition-colors hover:text-gold-soft">
                {l.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/sign-up" className="hidden text-sm text-white/70 transition-colors hover:text-gold-soft sm:block">
              Buat Akun
            </Link>
            <Link href="/sign-in" className="btn-gold px-4 py-2 text-sm">
              Masuk
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
