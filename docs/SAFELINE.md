# Panduan Pasang SafeLine WAF (GitHub: Chaitin/SafeLine)

SafeLine adalah Web Application Firewall (WAF) dari Chaitin. SafeLine dapat memblokir
serangan seperti SQL Injection, XSS, command injection, dan path traversal sebelum
request sampai ke aplikasi.

## Batasan penting

- SafeLine **tidak dapat berjalan di Vercel atau Cloudflare Workers**. SafeLine butuh
  server Linux sendiri (VPS) dengan Docker.
- Aplikasi ini sudah memiliki perlindungan bawaan yang aktif tanpa VPS:
  1. Semua query database memakai parameterized query (`$1`, `$2`, ...), sehingga input
     pengguna tidak pernah digabung langsung ke perintah SQL.
  2. `worker.js` (Cloudflare) dan `proxy.ts` (Next.js) memblokir pola serangan SQL
     Injection, XSS, dan path traversal pada URL/query, serta membatasi percobaan
     login/register (rate limit).
  3. Security header (X-Frame-Options, X-Content-Type-Options, HSTS, dll.) aktif.
- Gunakan SafeLine bila Anda ingin lapisan WAF tambahan di depan domain aplikasi.

## Kebutuhan server

- VPS Linux (Ubuntu 22.04/24.04 atau Debian 12) atau server sendiri.
- Minimal 1 CPU core, 1 GB RAM, 5 GB disk kosong. Disarankan 2 core / 4 GB RAM.
- CPU mendukung instruksi SSSE3. Cek dengan: `lscpu | grep -o ssse3`
- Docker 20.10.14+ dan Docker Compose 2.0+.
- Port 80 dan 443 terbuka di firewall VPS, serta port 9443 untuk dashboard SafeLine.

## Langkah 1 — Pasang Docker

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

## Langkah 2 — Pasang SafeLine

```bash
bash -c "$(curl -fsSLk https://waf.chaitin.com/release/latest/manager.sh)" -- --en
```

Setelah selesai, buka dashboard SafeLine:

```
https://IP-VPS-ANDA:9443
```

Ikuti wizard awal untuk membuat akun admin SafeLine.

## Langkah 3 — Tambah Application (Situs)

Di dashboard SafeLine, buka menu **Websites / Applications → Add Site**:

| Isian | Nilai |
| --- | --- |
| Domain | `reimburse-budgeting.com` (atau domain Anda yang aktif) |
| Port | `443` (HTTPS) dan `80` (redirect ke HTTPS) |
| SSL Certificate | Upload sertifikat + private key untuk domain tersebut |
| Upstream | `https://reimbursementbudgetingasnet.vercel.app` |
| Host Header | `reimbursementbudgetingasnet.vercel.app` |

Catatan:

- Upstream harus memakai Host `reimbursementbudgetingasnet.vercel.app` agar Vercel
  mengenali aplikasi. Bila opsi Host Header tidak ada di versi SafeLine Anda, gunakan
  upstream `https://rmbrab.asnet.workers.dev` setelah Worker aktif (Worker sudah
  mengatur Host dengan benar).
- Aktifkan proteksi **SQL Injection**, **XSS**, **Command Injection**, dan
  **Path Traversal** (biasanya aktif secara default).
- Aktifkan juga **Rate Limit** untuk `/api/auth/login` dan `/api/register`.

## Langkah 4 — Arahkan domain ke SafeLine

Di DNS (Cloudflare → DNS → Records), buat record:

| Type | Name | Content | Proxy status |
| --- | --- | --- | --- |
| A | `@` (atau `www`) | `IP-VPS-ANDA` | DNS only (awan abu-abu) dulu |

Biarkan **DNS only** pada tahap awal agar SSL Let's Encrypt di SafeLine bisa
diverifikasi. Setelah HTTPS di SafeLine aktif, Anda dapat mengaktifkan proxy
Cloudflare bila perlu.

## Langkah 5 — Uji

```bash
# Request normal harus 200
curl -I https://reimburse-budgeting.com/

# Request berisi pola SQL Injection harus ditolak (400/403)
curl -i "https://reimburse-budgeting.com/?id=1%20or%201=1"

# Request berisi pola XSS harus ditolak (400/403)
curl -i "https://reimburse-budgeting.com/?q=%3Cscript%3Ealert(1)%3C/script%3E"
```

Lihat juga **Logs → Attack Logs** di dashboard SafeLine untuk memantau request yang
diblokir.

## Alternatif tanpa VPS: Cloudflare WAF

Bila tidak ingin menyewa VPS:

1. Deploy Worker `rmbrab` (sudah berisi filter keamanan di `worker.js`).
2. Di dashboard Cloudflare → zona domain → **Security → WAF**, aktifkan
   **Managed Rules** (Cloudflare Free plan menyediakan managed rules terbatas) dan
   buat **Custom Rule** untuk memblokir pola SQL Injection/XSS pada query string.
3. Aktifkan **Bot Fight Mode** dan **Rate Limiting** untuk `/api/auth/login` dan
   `/api/register`.
