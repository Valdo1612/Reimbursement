"use client";

import { useState } from "react";

type Sheet = "guide" | "done" | null;

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && window.navigator.maxTouchPoints > 1);
}

/**
 * Tombol pojok kanan atas: logo ASNET + tulisan "Klik logo ini agar menjadi aplikasi".
 * Di Android/desktop (Chrome/Edge) memakai prompt install PWA; bila prompt tidak tersedia,
 * atau di iPhone/iPad, modal menampilkan panduan lengkap untuk Android, iOS, dan komputer.
 */
export default function InstallAppButton() {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [iosFirst, setIosFirst] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (isStandalone()) {
      setSheet("done");
      return;
    }
    setIosFirst(isIOS());
    const ev = window.__asnetInstallPrompt;
    if (ev) {
      try {
        setBusy(true);
        await ev.prompt();
        const choice = await ev.userChoice;
        window.__asnetInstallPrompt = null;
        if (choice.outcome === "accepted") setSheet("done");
      } catch {
        setSheet("guide");
      } finally {
        setBusy(false);
      }
      return;
    }
    setSheet("guide");
  }

  const androidGuide = (
    <div className="rounded-2xl border border-gold/20 bg-white/[0.03] p-4 text-left">
      <p className="flex items-center gap-2 font-display text-sm font-bold text-gold-soft">
        <span aria-hidden="true">🤖</span> HP Android (Chrome / Edge)
      </p>
      <ol className="mt-2.5 space-y-1.5 text-sm muted">
        <li>1. Buka halaman ini di Chrome atau Edge.</li>
        <li>
          2. Ketuk menu <b>⋮</b> di kanan atas browser.
        </li>
        <li>
          3. Pilih <b>Tambahkan aplikasi</b> / <b>Install app</b>.
        </li>
        <li>
          4. Pilih nama <b>ASNET Reimb.&amp;Budget.</b> lalu ketuk <b>Install</b>.
        </li>
      </ol>
    </div>
  );

  const iosGuide = (
    <div className="rounded-2xl border border-gold/20 bg-white/[0.03] p-4 text-left">
      <p className="flex items-center gap-2 font-display text-sm font-bold text-gold-soft">
        <span aria-hidden="true">🍎</span> HP iPhone / iPad (iOS — Safari)
      </p>
      <ol className="mt-2.5 space-y-1.5 text-sm muted">
        <li>1. Buka halaman ini di Safari (iPhone/iPad).</li>
        <li>
          2. Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) di bawah layar.
        </li>
        <li>
          3. Gulir lalu pilih <b>Tambahkan ke Layar Utama</b> (Add to Home Screen).
        </li>
        <li>
          4. Nama aplikasi <b>ASNET Reimb.&amp;Budget.</b> lalu ketuk <b>Tambah</b>.
        </li>
      </ol>
      <p className="mt-2 text-[11px] leading-relaxed soft">
        Pilihan Install otomatis tidak muncul di iPhone/iPad. Wajib lewat Safari; di Chrome iOS pilih
        menu <b>Bagikan</b> juga.
      </p>
    </div>
  );

  const desktopGuide = (
    <div className="rounded-2xl border border-gold/20 bg-white/[0.03] p-4 text-left">
      <p className="flex items-center gap-2 font-display text-sm font-bold text-gold-soft">
        <span aria-hidden="true">💻</span> Komputer (Chrome / Edge / Safari macOS)
      </p>
      <ol className="mt-2.5 space-y-1.5 text-sm muted">
        <li>
          1. Klik ikon <b>Install</b> di kanan alamat situs, atau menu <b>⋮</b> →{" "}
          <b>Cast, save, and share</b> → <b>Install page as app</b>.
        </li>
        <li>
          2. Pilih nama <b>ASNET Reimb.&amp;Budget.</b> lalu klik <b>Install</b>.
        </li>
        <li>
          3. Safari macOS: menu <b>File</b> → <b>Add to Dock</b>.
        </li>
      </ol>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={busy}
        title="Pasang ASNET Reimb.&Budget. sebagai aplikasi di HP atau komputer"
        className="flex max-w-[240px] items-center gap-2 rounded-2xl border border-gold/40 bg-gold/[0.08] px-2.5 py-1.5 text-left transition-colors hover:border-gold/70 hover:bg-gold/15 disabled:opacity-60"
      >
        <img
          src="/icon-asnet.png"
          alt="Logo ASNET"
          width={32}
          height={32}
          className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-gold/40"
        />
        <span className="text-[11px] leading-tight font-semibold text-gold-soft">
          Klik logo ini agar menjadi aplikasi
        </span>
      </button>

      {sheet ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-app-title"
          onClick={() => setSheet(null)}
        >
          <div
            className="panel-solid max-h-[90vh] w-full max-w-md overflow-y-auto p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src="/icon-asnet.png"
              alt="Logo ASNET"
              width={64}
              height={64}
              className="mx-auto h-16 w-16 rounded-2xl object-cover ring-1 ring-gold/40"
            />
            <h2 id="install-app-title" className="mt-4 font-display text-xl font-bold">
              {sheet === "done" ? "Aplikasi sudah terpasang" : "Panduan Pasang Aplikasi ASNET"}
            </h2>
            <p className="mt-1 text-xs text-gold-soft">ASNET Reimb.&amp;Budget.</p>

            {sheet === "done" ? (
              <p className="mt-3 text-sm muted">
                Buka aplikasi lewat ikon <b>ASNET Reimb.&amp;Budget.</b> di layar utama HP atau komputer
                Anda.
              </p>
            ) : (
              <>
                <p className="mt-3 text-xs muted">
                  Pilih panduan sesuai perangkat Anda: Android, iPhone/iPad (iOS), atau komputer.
                </p>
                <div className="mt-4 space-y-3">
                  {iosFirst ? (
                    <>
                      {iosGuide}
                      {androidGuide}
                    </>
                  ) : (
                    <>
                      {androidGuide}
                      {iosGuide}
                    </>
                  )}
                  {desktopGuide}
                </div>
                <p className="mt-3 text-left text-[11px] leading-relaxed soft">
                  Jika tombol Install belum muncul di Android/komputer, muat ulang halaman ini sekali di
                  Chrome/Edge.
                </p>
              </>
            )}

            <button type="button" onClick={() => setSheet(null)} className="btn-gold mt-5 w-full">
              Tutup
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
