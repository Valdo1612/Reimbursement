// Tipe bersama untuk server dan browser (tanpa secret).

export const ROLES = ["pekerja", "hrd", "finance", "hrd_finance", "superadmin"] as const;
export type Role = (typeof ROLES)[number];

export const roleLabel: Record<Role, string> = {
  pekerja: "Pekerja",
  hrd: "HRD",
  finance: "Finance",
  hrd_finance: "HRD & Finance",
  superadmin: "Super Admin",
};

export type MenuDef = { key: string; label: string; soon?: boolean };

export const MENUS_BY_ROLE: Record<Role, MenuDef[]> = {
  pekerja: [
    { key: "home", label: "Home" },
    { key: "pengajuan", label: "Pengajuan" },
    { key: "diterima", label: "Pengajuan di Terima" },
    { key: "approve_budgeting", label: "Pengajuan Budgeting" },
    { key: "pending_proof", label: "Pending - Bukti Pengeluaran Budgeting" },
    { key: "selesai", label: "Pengajuan Selesai" },
    { key: "ditolak", label: "Pengajuan di Tolak" },
  ],
  hrd: [
    { key: "home", label: "Home" },
    { key: "pengajuan", label: "Pengajuan" },
    { key: "approval", label: "Approval" },
    { key: "reject", label: "Reject" },
    { key: "upload", label: "Upload Bukti Transfer" },
    { key: "pending_proof", label: "Pending - Bukti bayar Budgeting" },
    { key: "selesai", label: "Bukti Transfer Terkirim" },
  ],
  finance: [
    { key: "home", label: "Home" },
    { key: "pengajuan", label: "Pengajuan" },
    { key: "approval", label: "Approval" },
    { key: "reject", label: "Reject" },
    { key: "upload", label: "Upload Bukti Transfer" },
    { key: "pending_proof", label: "Pending - Bukti bayar Budgeting" },
    { key: "selesai", label: "Bukti Transfer Terkirim" },
  ],
  hrd_finance: [
    { key: "home", label: "Home" },
    { key: "pengajuan", label: "Pengajuan" },
    { key: "approval", label: "Approval" },
    { key: "reject", label: "Reject" },
    { key: "upload", label: "Upload Bukti Transfer" },
    { key: "pending_proof", label: "Pending - Bukti bayar Budgeting" },
    { key: "selesai", label: "Bukti Transfer Terkirim" },
  ],
  superadmin: [
    { key: "home", label: "Home" },
    { key: "account", label: "Account" },
    { key: "request", label: "Request List" },
    { key: "pending", label: "Pending List" },
  ],
};

export const HRD_DIVISION = "Human Resource [HRD&GA]";
export const SUPERADMIN_PW_KEY = "asnet_superadmin_password";
export const FINANCE_DIVISION = "Finance";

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

export function needsSignature(division: string): boolean {
  return division === HRD_DIVISION || division === FINANCE_DIVISION;
}

export type Kategori = "Reimburse" | "Budgeting";
export type Status =
  | "pending_hrd"
  | "pending_finance"
  | "approved_finance"
  | "pending_proof"
  | "proof_uploaded"
  | "done"
  | "rejected";
export type RejectedBy = "HRD" | "Finance" | "Super Admin";

export type JENIS = readonly string[];
export const JENIS_PENGELUARAN = ["Transport", "Konsumsi", "Green Fee", "Entertainment"] as const;
export const TRANSPORT_DETAIL = ["Bensin Motor", "Bensin Mobil", "Tol", "Parkir"] as const;
export const LAINNYA = "Lainnya";
export const TANPA_BUKTI = "Tidak ada kuitansi, langsung diberikan cash";

export type DecisionEntry = {
  actor: RejectedBy;
  action: "approve" | "reject" | "resubmit";
  by: string;
  at: string;
  actorId?: string;
};

export type AppUser = {
  id: string;
  clerkUserId: string;
  nama: string;
  username: string;
  email: string;
  division: string;
  role: Role;
  phone: string | null;
  signatureFileId: string | null;
  signatureName: string | null;
  financeSameAsHRD: boolean | null;
  access: Record<string, boolean>;
  password?: string | null;
};

export type RequestItemProof = {
  id: string;
  fileId: string;
  nama: string;
};

export type RequestItem = {
  id: string;
  urutan: number;
  tanggal: string;
  jenis: string;
  deskripsi: string;
  qty: number;
  satuan: number;
  nominal: number;
  buktiFileId: string | null;
  buktiNama: string | null;
  buktiFiles: RequestItemProof[];
  buktiAlasan: string | null;
  reimburseNomor: string | null;
};

export type AppRequest = {
  id: string;
  no: string;
  ownerId: string;
  ownerUsername: string;
  nama: string;
  divisi: string;
  ownerPhone: string | null;
  kategori: Kategori;
  keperluan: string;
  nik: string | null;
  tanggalPengajuan: string;
  submittedAt: string | null;
  tanggalPengeluaran: string | null;
  nominal: number;
  totalAwal: number;
  status: Status;
  rejectedBy: RejectedBy | null;
  pdfFileId: string | null;
  flyerFileId: string | null;
  flyerNama: string | null;
  buktiTransferFileId: string | null;
  buktiTransferNama: string | null;
  buktiTransferAt: string | null;
  buktiTransferBy: string | null;
  buktiTransferActor: RejectedBy | null;
  buktiTransferActorId: string | null;
  proofRejectReason: string | null;
  proofRejectBy: string | null;
  proofRejectAt: string | null;
  history: DecisionEntry[];
  items: RequestItem[];
  createdAt: string;
  updatedAt: string;
};

export function statusLabel(r: Pick<AppRequest, "status" | "rejectedBy" | "kategori">): string {
  switch (r.status) {
    case "pending_hrd":
      return "Menunggu Approval HRD";
    case "pending_finance":
      return "Disetujui HRD — menunggu Approval Finance";
    case "approved_finance":
      return r.kategori === "Reimburse"
        ? "Disetujui Finance — menunggu Upload Bukti Transfer"
        : "Disetujui — siap dibayar";
    case "pending_proof":
      return "Pengajuan Budgeting — Pending - Bukti Pengeluaran Budgeting";
    case "proof_uploaded":
      return "Bukti terunggah — menunggu Proof Confirmed";
    case "done":
      return r.kategori === "Budgeting"
        ? "Proof dikonfirmasi — Selesai"
        : "Bukti Transfer Terkirim";
    case "rejected":
      return r.rejectedBy ? `Ditolak ${r.rejectedBy}` : "Ditolak";
  }
}

export type PdfWatermark = "rejected" | "resubmitted" | "proof_required" | "paid" | null;
