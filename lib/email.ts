import "server-only";
import { Resend } from "resend";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function appUrl(fallbackOrigin?: string): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    fallbackOrigin ||
    "https://reimbursementbudgeting-asnet.vercel.app"
  ).replace(/\/$/, "");
}

export async function sendWelcomeEmail(opts: {
  to: string;
  nama: string;
  username: string;
  password: string;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.RESEND_TOKEN || process.env.RESEND_API_KEY;
  if (!token) return { ok: false, error: "RESEND_TOKEN belum diatur." };
  const resend = new Resend(token);
  const from = process.env.RESEND_FROM || "ASNET <onboarding@resend.dev>";
  const url = appUrl(opts.url);
  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#0b0906;padding:32px 16px;">
    <div style="max-width:560px;margin:0 auto;background:#14100a;border:1px solid #f6b51e33;border-radius:18px;padding:28px 26px;color:#f8f1e0;line-height:1.65;font-size:15px;">
      <p style="margin:0 0 14px;">Selamat akun anda telah terdaftar,</p>
      <p style="margin:0 0 14px;">Silahkan anda mulai untuk melaporkan "Reimbursement" ataupun pengajuan "Budgeting" anda melalui aplikasi ini (<a href="${esc(url)}" style="color:#ffd97a;">${esc(url)}</a>), dengan :</p>
      <table style="margin:0 0 14px;border-collapse:collapse;font-size:15px;">
        <tr><td style="padding:2px 12px 2px 0;color:#c9b98f;">Username</td><td style="padding:2px 0;">: <b>${esc(opts.username)}</b></td></tr>
        <tr><td style="padding:2px 12px 2px 0;color:#c9b98f;">Password</td><td style="padding:2px 0;">: <b>${esc(opts.password)}</b></td></tr>
      </table>
      <p style="margin:22px 0 14px;font-weight:700;font-style:italic;color:#ffd97a;">Kejujuran tidak selalu menguntungkan, tetapi ketidakjujuran selalu merugikan.</p>
      <p style="margin:0;">Salam ASNET</p>
    </div>
  </div>`;
  try {
    const res = await resend.emails.send({
      from,
      to: [opts.to],
      subject: "Selamat akun anda telah terdaftar — ASNET",
      html,
      text: `Selamat akun anda telah terdaftar,\n\nSilahkan anda mulai untuk melaporkan "Reimbursement" ataupun pengajuan "Budgeting" anda melalui aplikasi ini (${url}), dengan :\n\nUsername : ${opts.username}\nPassword : ${opts.password}\n\nKejujuran tidak selalu menguntungkan, tetapi ketidakjujuran selalu merugikan.\n\nSalam ASNET`,
    });
    if (res.error) return { ok: false, error: res.error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal mengirim email." };
  }
}
