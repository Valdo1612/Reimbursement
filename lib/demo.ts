// ============================================================================
// MODE TRIAL — data & tipe untuk demo tanpa database.
// Tidak memakai Clerk, Convex, Neon, penyimpanan file, atau API luar.
// Semua data hidup di memori browser dan kembali ke contoh saat halaman dimuat ulang.
// Berkas khusus trial: lib/demo.ts, components/trial/*, app/sign-in, app/sign-up, app/dashboard.
// ============================================================================

export const roles = ["pekerja", "hrd", "finance", "superadmin"] as const;
export type Role = (typeof roles)[number];

export const roleLabel: Record<Role, string> = {
  pekerja: "Pekerja",
  hrd: "HRD",
  finance: "Finance",
  superadmin: "Super Admin",
};

export type MenuDef = { key: string; label: string };

// Daftar menu tiap peran (mengikuti Flowchart 1–4 + tambahan dari pemilik proyek).
export const menusByRole: Record<Role, MenuDef[]> = {
  pekerja: [
    { key: "pengajuan", label: "Pengajuan" },
    { key: "diterima", label: "Pengajuan di Terima" },
    { key: "selesai", label: "Pengajuan Selesai" },
    { key: "ditolak", label: "Pengajuan di Tolak" },
  ],
  hrd: [
    { key: "pengajuan", label: "Pengajuan" },
    { key: "approval", label: "Approval" },
    { key: "reject", label: "Reject" },
    { key: "upload", label: "Upload Bukti Transfer" },
    { key: "selesai", label: "Selesai" },
  ],
  finance: [
    { key: "pengajuan", label: "Pengajuan" },
    { key: "approval", label: "Approval" },
    { key: "reject", label: "Reject" },
    { key: "upload", label: "Upload Bukti Transfer" },
    { key: "selesai", label: "Selesai" },
  ],
  superadmin: [
    { key: "home", label: "Home" },
    { key: "account", label: "Account" },
    { key: "request", label: "Request List" },
    { key: "pending", label: "Pending List" },
  ],
};

export const HRD_DIVISION = "Human Resource [HRD]";
export const FINANCE_DIVISION = "Finance";

// Pilihan Divisi/Departement saat Sign Up. Super Admin dapat menambah/menghapus
// pilihan selain dua divisi inti (HRD dan Finance) dari menu Account.
export const DEFAULT_DIVISIONS: string[] = [
  HRD_DIVISION,
  "Legal",
  FINANCE_DIVISION,
  "Teknisi",
  "Purchasing",
  "Marketing",
  "Network Operation Center [NOC]",
  "Security",
  "Admin",
  "Sosmed",
];

// Tanda tangan wajib diunggah saat Sign Up untuk divisi HRD dan Finance.
export function needsSignature(division: string): boolean {
  return division === HRD_DIVISION || division === FINANCE_DIVISION;
}

export type RequestStatus =
  | "pending_hrd"
  | "pending_finance"
  | "approved_finance"
  | "done"
  | "rejected";

export type Kategori = "Reimburse" | "Budgeting";
export type RejectedBy = "HRD" | "Finance" | "Super Admin";
export type Tone = "amber" | "green" | "red" | "blue" | "gold";

export type RequestItem = {
  id: string;
  tanggal: string;
  /** b2 — Transport, Konsumsi, Green Fee, Entertainment, atau lainnya. */
  jenis: string;
  /** b3 — deskripsi, atau jenis detail untuk Transport (Bensin Motor, Tol, dll.). */
  deskripsi: string;
  qty: number;
  /** Harga satuan (besaran angka). Nominal = qty x satuan. */
  satuan: number;
  nominal: number;
  /** b6 — nama file bukti, atau "Tidak ada bukti — tunai". */
  bukti?: string;
};

export type TrialRequest = {
  id: string;
  no: string;
  ownerUsername: string;
  nama: string;
  divisi: string;
  kategori: Kategori;
  keperluan: string;
  nik?: string;
  tanggalPengeluaran?: string;
  nominal: number;
  status: RequestStatus;
  rejectedBy?: RejectedBy;
  bukti?: string;
  tanggal: string;
  items?: RequestItem[];
};

export type TrialUser = {
  id: string;
  nama: string;
  username: string;
  email: string;
  division: string;
  role: Role;
  password?: string;
  signatureName?: string;
  // Hanya untuk divisi Finance: true = memilih "Ya" (menu Finance), false = "Tidak" (menu Pekerja).
  financeSameAsHRD?: boolean | null;
  // Menu yang dinonaktifkan Super Admin untuk akun ini (key menu -> false).
  access: Record<string, boolean>;
  accessRequest?: string;
};

export function formatRupiah(nominal: number): string {
  return "Rp " + Math.round(nominal).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// ---------------------------------------------------------------------------
// Isian form pengajuan (Flowchart 3)
// ---------------------------------------------------------------------------

export const JENIS_PENGELUARAN = ["Transport", "Konsumsi", "Green Fee", "Entertainment"] as const;
export const TRANSPORT_DETAIL = ["Bensin Motor", "Bensin Mobil", "Tol", "Parkir"] as const;
export const ENTERTAINMENT_DETAIL = [
  "Karaoke Masterpiece",
  "Cabin",
  "The Hall",
] as const;
export const LAINNYA = "Lainnya";
export const TANPA_BUKTI = "Tidak ada bukti — tunai";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

/** Tanggal ISO (YYYY-MM-DD) ke tampilan 21/12/2026. */
export function formatTanggal(iso: string): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function todayIso(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}

export function today(): string {
  return todayIso();
}

/** Format nomor form: XXXXX/UAS/RMB.V/YY (Reimburse) atau XXXXX/UAS/RAB.V/YY (Budgeting). */
export function formatNomor(urut: number, kategori: Kategori, dateIso: string): string {
  const [y, m] = dateIso.split("-");
  const roman = ROMAN[Math.max(0, Math.min(11, Number(m) - 1))];
  const kode = kategori === "Reimburse" ? "RMB" : "RAB";
  return `${String(urut).padStart(5, "0")}/UAS/${kode}.${roman}/${y.slice(-2)}`;
}

/** Placeholder saat form masih terbuka: [Otomatis]/UAS/RMB.V/26 */
export function nomorPlaceholder(kategori: Kategori, dateIso: string = todayIso()): string {
  return formatNomor(0, kategori, dateIso).replace("00000", "[Otomatis]");
}

/** Nomor urut berikutnya per kategori per tahun. (Di mode final dihitung di backend.) */
export function nextNomor(requests: TrialRequest[], kategori: Kategori, dateIso: string): string {
  const year = dateIso.slice(-2);
  const kode = kategori === "Reimburse" ? "RMB" : "RAB";
  let max = 0;
  for (const r of requests) {
    if (r.kategori !== kategori) continue;
    const m = r.no.match(/^(\d{5})\/UAS\/(RMB|RAB)\.[IVX]+\/(\d{2})$/);
    if (m && m[2] === kode && m[3] === year) max = Math.max(max, Number(m[1]));
  }
  return formatNomor(max + 1, kategori, dateIso);
}

/** Status setelah disetujui pada tahap peran tertentu. */
export function nextStage(role: "hrd" | "finance"): RequestStatus {
  return role === "hrd" ? "pending_finance" : "approved_finance";
}

/** Status setelah Super Admin approve dari Pending List: lanjut ke tahap berikutnya. */
export function nextStageSuperAdmin(r: TrialRequest): RequestStatus {
  return r.status === "pending_hrd" ? "pending_finance" : "approved_finance";
}

/** Pengajuan milik pekerja masih boleh diedit selama belum dibayar / selesai. */
export function canEditRequest(r: TrialRequest): boolean {
  return r.status === "pending_hrd" || r.status === "pending_finance" || r.status === "rejected";
}

export function statusLabel(r: TrialRequest): string {
  switch (r.status) {
    case "pending_hrd":
      return "Menunggu Approval HRD";
    case "pending_finance":
      return "Disetujui HRD — menunggu Approval Finance";
    case "approved_finance":
      return "Disetujui Finance — siap dibayar";
    case "done":
      return "Bukti transfer terunggah — Selesai";
    case "rejected":
      return r.rejectedBy ? `Ditolak ${r.rejectedBy}` : "Ditolak";
  }
}

export function statusTone(r: TrialRequest): Tone {
  switch (r.status) {
    case "pending_hrd":
      return "amber";
    case "pending_finance":
      return "blue";
    case "approved_finance":
      return "gold";
    case "done":
      return "green";
    case "rejected":
      return "red";
  }
}

// ---------------------------------------------------------------------------
// Data contoh (in-memory)
// ---------------------------------------------------------------------------

export const initialUsers: TrialUser[] = [
  {
    id: "u1",
    nama: "Super Admin",
    username: "superadmin",
    email: "superadmin@as.net.id",
    division: "Admin",
    role: "superadmin",
    access: {},
  },
  {
    id: "u2",
    nama: "Siti Aminah",
    username: "siti.a",
    email: "siti.aminah@as.net.id",
    division: HRD_DIVISION,
    role: "hrd",
    signatureName: "ttd-siti-aminah.png",
    access: {},
  },
  {
    id: "u3",
    nama: "Budi Saputera",
    username: "budi.s",
    email: "budi.saputera@gmail.com",
    division: FINANCE_DIVISION,
    role: "finance",
    signatureName: "ttd-budi-saputera.png",
    financeSameAsHRD: true,
    access: {},
  },
  {
    id: "u4",
    nama: "Maya Putri",
    username: "maya.p",
    email: "maya.putri@as.net.id",
    division: FINANCE_DIVISION,
    role: "pekerja",
    signatureName: "ttd-maya-putri.png",
    financeSameAsHRD: false,
    access: {},
    accessRequest: "Minta akses tampilan menu Finance",
  },
  {
    id: "u5",
    nama: "Rudi Hartono",
    username: "rudi.h",
    email: "rudi.hartono@as.net.id",
    division: "Teknisi",
    role: "pekerja",
    access: {},
  },
];

export const initialRequests: TrialRequest[] = [
  {
    id: "r1",
    no: "00015/UAS/RMB.V/26",
    ownerUsername: "budi.s",
    nama: "Budi Saputera",
    divisi: FINANCE_DIVISION,
    kategori: "Reimburse",
    keperluan: "Transport kunjungan klien",
    nominal: 1250000,
    status: "pending_hrd",
    tanggal: "2026-12-15",
  },
  {
    id: "r2",
    no: "00023/UAS/RMB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Reimburse",
    keperluan: "Konsumsi rapat proyek",
    nominal: 750000,
    status: "pending_hrd",
    tanggal: "2026-12-16",
  },
  {
    id: "r3",
    no: "00007/UAS/RAB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Budgeting",
    keperluan: "Perangkat instalasi jaringan",
    nominal: 15000000,
    status: "pending_finance",
    tanggal: "2026-12-14",
  },
  {
    id: "r4",
    no: "00010/UAS/RMB.V/26",
    ownerUsername: "siti.a",
    nama: "Siti Aminah",
    divisi: HRD_DIVISION,
    kategori: "Reimburse",
    keperluan: "Pelatihan karyawan",
    nominal: 3400000,
    status: "pending_finance",
    tanggal: "2026-12-13",
  },
  {
    id: "r5",
    no: "00001/UAS/RMB.V/26",
    ownerUsername: "maya.p",
    nama: "Maya Putri",
    divisi: FINANCE_DIVISION,
    kategori: "Reimburse",
    keperluan: "Konsumsi kegiatan",
    nominal: 540000,
    status: "pending_finance",
    tanggal: "2026-12-12",
  },
  {
    id: "r6",
    no: "00009/UAS/RMB.V/26",
    ownerUsername: "budi.s",
    nama: "Budi Saputera",
    divisi: FINANCE_DIVISION,
    kategori: "Reimburse",
    keperluan: "Perjalanan dinas",
    nominal: 2100000,
    status: "approved_finance",
    tanggal: "2026-12-11",
  },
  {
    id: "r7",
    no: "00004/UAS/RAB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Budgeting",
    keperluan: "Sewa peralatan",
    nominal: 4500000,
    status: "approved_finance",
    tanggal: "2026-12-10",
  },
  {
    id: "r8",
    no: "00012/UAS/RMB.V/26",
    ownerUsername: "siti.a",
    nama: "Siti Aminah",
    divisi: HRD_DIVISION,
    kategori: "Reimburse",
    keperluan: "ATK divisi",
    nominal: 620000,
    status: "done",
    bukti: "Bukti-Transfer-00012.pdf",
    tanggal: "2026-12-08",
  },
  {
    id: "r9",
    no: "00008/UAS/RAB.V/26",
    ownerUsername: "budi.s",
    nama: "Budi Saputera",
    divisi: FINANCE_DIVISION,
    kategori: "Budgeting",
    keperluan: "Lisensi software",
    nominal: 2800000,
    status: "done",
    bukti: "Bukti-Transfer-00008.pdf",
    tanggal: "2026-12-07",
  },
  {
    id: "r10",
    no: "00002/UAS/RMB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Reimburse",
    keperluan: "Biaya pengiriman dokumen",
    nominal: 320000,
    status: "done",
    bukti: "Bukti-Transfer-00002.pdf",
    tanggal: "2026-12-06",
  },
  {
    id: "r11",
    no: "00003/UAS/RMB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Reimburse",
    keperluan: "Parkir & tol",
    nominal: 180000,
    status: "rejected",
    rejectedBy: "HRD",
    tanggal: "2026-12-05",
  },
  {
    id: "r12",
    no: "00005/UAS/RAB.V/26",
    ownerUsername: "rudi.h",
    nama: "Rudi Hartono",
    divisi: "Teknisi",
    kategori: "Budgeting",
    keperluan: "Peralatan kantor",
    nominal: 800000,
    status: "rejected",
    rejectedBy: "Finance",
    tanggal: "2026-12-04",
  },
];
