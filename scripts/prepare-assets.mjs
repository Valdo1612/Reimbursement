// Menyalin logo ASNET dari .freebuff/Logo ke public/ dan membuat ikon PWA.
// Dijalankan otomatis sebelum `npm run dev` dan `npm run build`.
import { access, copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const logoDir = path.join(root, ".freebuff", "Logo");
const srcIcon = path.join(logoDir, "Icon ASNET.png");
const srcLogo = path.join(logoDir, "Logo ASNET.jpg");
const pub = path.join(root, "public");
const icons = path.join(pub, "icons");

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(icons, { recursive: true });

  // Salin worker PDF.js (untuk tombol "Save As Pict." di PDF Receipt).
  const workerSrc = path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
  if (await exists(workerSrc)) {
    await copyFile(workerSrc, path.join(pub, "pdf.worker.min.mjs"));
  }

  if (!(await exists(srcIcon))) {
    if (await exists(path.join(icons, "icon-512.png"))) {
      console.log("[asnet] Ikon PWA sudah ada, lewati.");
      return;
    }
    throw new Error("Logo sumber tidak ditemukan di .freebuff/Logo");
  }

  await copyFile(srcIcon, path.join(pub, "icon-asnet.png"));
  if (await exists(srcLogo)) await copyFile(srcLogo, path.join(pub, "logo-asnet.jpg"));

  const sizes = [
    [192, "icon-192.png", 1],
    [512, "icon-512.png", 1],
    [180, "apple-touch-icon.png", 1],
    [32, "favicon-32.png", 1],
  ];

  for (const [size, name, ratio] of sizes) {
    const inner = Math.round(size * ratio);
    await sharp(srcIcon)
      .resize(inner, inner, { fit: "cover" })
      .extend({
        top: Math.floor((size - inner) / 2),
        bottom: Math.ceil((size - inner) / 2),
        left: Math.floor((size - inner) / 2),
        right: Math.ceil((size - inner) / 2),
        background: { r: 5, g: 4, b: 3 },
      })
      .png()
      .toFile(path.join(pub, name));
  }

  // Maskable: logo 74% di tengah kanvas hitam (aman untuk crop bulat Android)
  const inner = Math.round(512 * 0.74);
  await sharp(srcIcon)
    .resize(inner, inner, { fit: "cover" })
    .extend({
      top: Math.floor((512 - inner) / 2),
      bottom: Math.ceil((512 - inner) / 2),
      left: Math.floor((512 - inner) / 2),
      right: Math.ceil((512 - inner) / 2),
      background: { r: 5, g: 4, b: 3 },
    })
    .png()
    .toFile(path.join(icons, "maskable-512.png"));

  for (const [size, name] of sizes.filter((s) => s[0] !== 32)) {
    await copyFile(path.join(pub, name), path.join(icons, name));
  }

  console.log("[asnet] Aset & ikon PWA siap di public/.");
}

main().catch((err) => {
  console.error("[asnet] Gagal menyiapkan aset:", err.message);
  process.exitCode = 1;
});
