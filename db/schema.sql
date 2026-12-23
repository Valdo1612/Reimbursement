-- ============================================================================
-- ASNET Reimburse & Budgeting — skema database Neon (PostgreSQL)
-- Jalankan di Neon → SQL Editor (atau: psql "$DATABASE_URL" -f db/schema.sql)
-- Aman dijalankan ulang (idempotent).
-- Data live (approval realtime) dipegang Convex; Neon menyimpan data permanen
-- dan seluruh file PDF disimpan di Convex File Storage (id file tercatat di sini).
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Divisi / Departement (pilihan saat Sign Up; Super Admin dapat menambah)
-- ---------------------------------------------------------------------------
create table if not exists divisions (
  id serial primary key,
  name text not null unique,
  is_core boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

-- Migrasi nama divisi HRD lama ke nama baru (aman untuk database yang sudah berjalan).
update divisions set name = 'Human Resource [HRD&GA]'
where name in ('Human Resource [HRD]', 'Human Resource [HRD & GA ]')
  and not exists (select 1 from divisions where name = 'Human Resource [HRD&GA]');

insert into divisions (name, is_core, sort_order) values
  ('Human Resource [HRD&GA]', true, 1),
  ('Legal', false, 2),
  ('Finance', true, 3),
  ('Teknisi', false, 4),
  ('Purchasing', false, 5),
  ('Marketing', false, 6),
  ('Network Operation Center [NOC]', false, 7),
  ('Security', false, 8),
  ('Admin', false, 9),
  ('Sosmed', false, 10)
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- User (Clerk = login; baris ini menyimpan profil + peran + akses menu)
-- ---------------------------------------------------------------------------
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null unique,
  nama text not null,
  username text not null unique,
  email text not null unique,
  division_id int not null references divisions(id),
  role text not null default 'pekerja'
    check (role in ('pekerja', 'hrd', 'finance', 'hrd_finance', 'superadmin')),
  nik text,
  phone text,
  -- id file tanda tangan di Convex File Storage (wajib untuk divisi HRD & Finance)
  signature_file_id text,
  -- jawaban pop-up Sign Up divisi Finance dan HRD&GA
  finance_same_as_hrd boolean,
  -- menu yang dinonaktifkan Super Admin: {"approval": false, ...}
  menu_access jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_role_idx on users(role);
create index if not exists users_division_idx on users(division_id);

-- ---------------------------------------------------------------------------
-- Penghitung nomor form per tahun per kategori (anti-bentrok / concurrency safe)
-- ---------------------------------------------------------------------------
create table if not exists request_counters (
  tahun int not null,
  kategori text not null check (kategori in ('Reimburse', 'Budgeting')),
  last_number int not null default 0,
  primary key (tahun, kategori)
);

-- Ambil nomor urut berikutnya secara atomik. Contoh: 00024.
-- Format lengkap dibuat di backend:
--   Reimburse : XXXXX/UAS/RMB.V/YY  (V = angka romawi bulan)
--   Budgeting : XXXXX/UAS/RAB.V/YY
create or replace function next_request_number(p_kategori text, p_tanggal date)
returns int
language plpgsql
as $$
declare
  v_tahun int := extract(year from p_tanggal)::int;
  v_next int;
begin
  insert into request_counters (tahun, kategori, last_number)
  values (v_tahun, p_kategori, 1)
  on conflict (tahun, kategori)
  do update set last_number = request_counters.last_number + 1
  returning last_number into v_next;
  return v_next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pengajuan (header form)
-- ---------------------------------------------------------------------------
create table if not exists requests (
  id uuid primary key default gen_random_uuid(),
  nomor_form text not null unique,
  kategori text not null check (kategori in ('Reimburse', 'Budgeting')),
  owner_id uuid not null references users(id),
  owner_username text not null,
  nama text not null,
  divisi text not null,
  nik text,                              -- a4 (tidak wajib)
  keperluan text not null,               -- a3
  tanggal_pengajuan date not null default current_date, -- a5
  submitted_at text,                     -- waktu lokal perangkat saat Submit (ISO 8601 + offset)
  tanggal_pengeluaran date,              -- a6
  total_nominal bigint not null default 0 check (total_nominal >= 0), -- c1
  status text not null default 'pending_hrd'
    check (status in ('pending_hrd', 'pending_finance', 'approved_finance', 'pending_proof', 'proof_uploaded', 'done', 'rejected')),
  rejected_by text check (rejected_by in ('HRD', 'Finance', 'Super Admin')),
  reject_reason text,
  -- id file di Convex File Storage
  pdf_file_id text,                      -- PDF form pengajuan (nama file = nomor form)
  bukti_transfer_file_id text,           -- PDF bukti transfer dari HRD/Finance
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists requests_owner_idx on requests(owner_id);
create index if not exists requests_status_idx on requests(status);
create index if not exists requests_kategori_idx on requests(kategori);

-- ---------------------------------------------------------------------------
-- Rincian baris pengeluaran (b1–b6)
-- ---------------------------------------------------------------------------
create table if not exists request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references requests(id) on delete cascade,
  urutan int not null,
  tanggal date not null,                 -- b1
  jenis text not null,                   -- b2: Transport | Konsumsi | Green Fee | Entertainment | Lainnya
  deskripsi text not null,               -- b3
  qty int not null check (qty > 0),      -- b4
  harga_satuan bigint not null default 0 check (harga_satuan >= 0),
  nominal bigint not null default 0 check (nominal >= 0), -- b5 = qty x harga_satuan
  bukti_file_id text,                    -- b6 (file di Convex File Storage)
  bukti_nama text,                       -- atau "Tidak ada bukti — tunai"
  created_at timestamptz not null default now()
);

create index if not exists request_items_request_idx on request_items(request_id);

-- ---------------------------------------------------------------------------
-- Riwayat aksi (audit trail): siapa melakukan apa dan kapan
-- ---------------------------------------------------------------------------
create table if not exists request_events (
  id bigserial primary key,
  request_id uuid not null references requests(id) on delete cascade,
  actor_id uuid references users(id),
  actor_role text not null,
  aksi text not null check (aksi in (
    'submit', 'approve_hrd', 'reject_hrd', 'approve_finance', 'reject_finance',
    'upload_bukti', 'cancel_reject', 'resubmit', 'superadmin_approve', 'superadmin_reject',
    'confirm_proof', 'edit'
  )),
  catatan text,
  created_at timestamptz not null default now()
);

create index if not exists request_events_request_idx on request_events(request_id);

-- ---------------------------------------------------------------------------
-- Catatan keamanan:
-- 1. Aplikasi TIDAK menyimpan password. Login 100% di Clerk.
-- 2. DATABASE_URL hanya boleh ada di server (Convex / API route), tidak pernah
--    dikirim ke browser.
-- 3. Semua query dari browser lewat Convex (pakai token Clerk), bukan langsung
--    ke Neon. Convex memeriksa peran user sebelum menulis.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Tambahan untuk mode final (sudah dijalankan di Neon lewat migrasi):
-- 1) files: menyimpan file (PDF form, bukti kuitansi, bukti transfer, tanda tangan)
-- 2) users.password_plain: password user untuk tabel Account Super Admin + email Resend
-- 3) requests.decision_history: riwayat approve/reject/resubmit untuk PDF (kolom d1/d2)
-- ---------------------------------------------------------------------------
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  name text not null,
  mime text not null,
  size int not null default 0,
  data bytea not null,
  created_at timestamptz not null default now()
);

alter table users add column if not exists password_plain text;
alter table users add column if not exists signature_name text;
alter table requests add column if not exists bukti_transfer_nama text;
alter table requests add column if not exists bukti_transfer_at text;
alter table requests add column if not exists bukti_transfer_by text;
alter table requests add column if not exists bukti_transfer_actor text;
alter table requests add column if not exists bukti_transfer_actor_id uuid;
alter table requests add column if not exists flyer_file_id text;
alter table requests add column if not exists flyer_nama text;
alter table requests add column if not exists decision_history jsonb not null default '[]'::jsonb;
alter table requests add column if not exists submitted_at text;
alter table requests add column if not exists proof_reject_reason text;
alter table requests add column if not exists proof_reject_by text;
alter table requests add column if not exists proof_reject_at text;
alter table requests add column if not exists total_awal bigint;
update requests set total_awal = total_nominal where total_awal is null;
alter table request_items add column if not exists bukti_alasan text;
alter table request_items add column if not exists reimburse_nomor text;
create table if not exists request_item_bukti (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references request_items(id) on delete cascade,
  file_id text not null,
  nama text not null,
  urutan int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists request_item_bukti_item_idx on request_item_bukti(item_id);
update requests set submitted_at = to_char(created_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00' where submitted_at is null or submitted_at = '';
alter table users alter column phone drop not null;
alter table requests drop constraint if exists requests_status_check;
alter table requests add constraint requests_status_check check (status in (
  'pending_hrd','pending_finance','approved_finance','pending_proof','proof_uploaded','done','rejected'
));
alter table request_events drop constraint if exists request_events_aksi_check;
alter table request_events add constraint request_events_aksi_check check (aksi in (
  'submit','approve_hrd','reject_hrd','approve_finance','reject_finance',
  'upload_bukti','cancel_reject','resubmit','superadmin_approve','superadmin_reject','edit','confirm_proof','reject_proof'
));
