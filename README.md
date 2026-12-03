# CBT 46 — Computer Based Test
### SMK Negeri 46 Jakarta

**CBT 46** adalah Sistem Ujian Berbasis Komputer (*Computer Based Test*) resmi untuk **SMK Negeri 46 Jakarta** dengan tampilan modern, bersih, dan terintegrasi penuh dengan **Supabase PostgreSQL**. Sistem ini mencakup manajemen pengguna & rombel (DKV, MP, RPL, BR, AKL), bank soal 4 tipe penilaian otomatis penuh, paket ujian dengan snapshot soal beku, penjadwalan & aktivasi sesi oleh Administrator, Dashboard Siswa dengan 5 status jadwal & layar konfirmasi, pengerjaan ujian dengan timer server-authoritative & autosave, analisis butir soal, publikasi nilai, dan backup/restore snapshot JSON.

---

## 1. Akun Demo & Konfigurasi Supabase

Aplikasi menyertakan **akun demo** siap pakai untuk simulasi seluruh role.

| Role | Identitas / Username | Kata Sandi / Password Ujian | Keterangan |
|---|---|---|---|
| **Admin** | `admin` | `Admin46!2026` | Akses penuh sistem & manajemen CBT |
| **Guru (RPL)** | `guru.budi` | `Guru46!2026` | Bank soal & paket ujian RPL |
| **Guru (DKV)** | `guru.dewi` | `Guru46!2026` | Bank soal & paket ujian DKV |
| **Siswa (XII RPL 1)** | NIS `54201` (`siswa.ahmad`) | `UJIAN46` / `Siswa46!2026` | Masuk ke Dashboard Siswa & ujian simulasi |
| **Siswa (XII DKV 1)** | NIS `54202` (`siswa.siti`) | `UJIAN46` / `Siswa46!2026` | Masuk ke Dashboard Siswa & ujian simulasi |

### Menghubungkan Database Supabase
1. Buat project baru di Supabase lalu jalankan skrip DDL `supabase/schema.sql` melalui **Supabase Dashboard → SQL Editor** (atau sertakan `DATABASE_URL` agar server menerapkan skema otomatis).
2. Atur environment variables berikut pada server (Settings → Secrets atau `.env`):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET` *(opsional, default `question-images`)*
   - `DATABASE_URL` *(opsional, untuk menerapkan `supabase/schema.sql` otomatis)*

---

## 2. Hak Akses & Alur Per Role

### A. Administrator (Akses Penuh)
- **Dashboard Admin:** Ringkasan KPI, grafik aktivitas 7 hari, dan akses cepat ke seluruh modul.
- **Pengguna:** Mengelola akun Guru dan Siswa (tambah, edit, impor/ekspor CSV, reset password, aktif/nonaktifkan, penugasan kelas siswa).
- **Kelas:** Mengelola rombel resmi SMKN 46 Jakarta (`X`, `XI`, `XII`) untuk 5 jurusan: **DKV**, **MP**, **RPL**, **BR**, dan **AKL**.
- **Bank Soal:** Mengelola seluruh bank soal lintas guru dan mata pelajaran (4 tipe otomatis: *Pilihan Ganda*, *Pilihan Ganda Kompleks*, *Benar / Salah*, *Jawaban Singkat*).
- **Ujian:** Mengelola seluruh paket ujian, komposisi soal, durasi, KKM, *password ujian*, dan penguncian snapshot.
- **Jadwal Ujian:** Mengatur jadwal sesi ujian, memilih kelas peserta, token rilis, membuka/menutup sesi ujian (**Belum Dibuka** → **Sedang Berlangsung**), dan memantau progres peserta.
- **Hasil & Nilai:** Melihat nilai seluruh siswa, analisis butir soal, publikasi nilai, dan ekspor laporan CSV.
- **Backup & Restore:** Membuat snapshot JSON dan memulihkan data dengan validasi integritas.

### B. Guru (3 Menu Utama: Dashboard, Ujian, Hasil & Nilai)
- **Dashboard Guru:** Ringkasan statistik soal & ujian milik sendiri serta pintasan cepat.
- **Ujian:** Mengelola paket ujian milik sendiri serta bank soal dan jadwal terkait miliknya.
- **Hasil & Nilai:** Melihat nilai dan analisis butir soal untuk ujian miliknya sendiri.

### C. Siswa (Dashboard Siswa → Jadwal → Konfirmasi → Pengerjaan Ujian)
1. **Login Siswa** menggunakan Nomor Ujian / NIS dan kata sandi / password ujian.
2. **Dashboard Siswa:** Menampilkan identitas peserta (Nama, Nomor Ujian/NIS, Kelas, Jurusan), informasi/pengumuman sekolah, dan daftar jadwal ujian dengan 5 status jelas:
   - **Akan Datang:** Belum memasuki waktu pelaksanaan.
   - **Belum Dibuka:** Jadwal sudah tiba tetapi belum diaktifkan Administrator.
   - **Sedang Berlangsung:** Sesi telah dibuka Administrator dan tombol **Mulai Ujian** aktif.
   - **Selesai:** Ujian telah berakhir atau sudah dikumpulkan.
   - **Tidak Tersedia:** Siswa tidak terdaftar sebagai peserta pada sesi tersebut.
3. **Konfirmasi Ujian:** Memeriksa detail mata pelajaran, nama ujian, tanggal, jam, durasi, jumlah soal, tata tertib, dan token (jika diaktifkan) sebelum memulai pengerjaan.
4. **Pengerjaan & Pengumpulan:** Timer tersinkronisasi server, pengacakan soal & opsi per peserta, autosave dengan proteksi timestamp, dan penilaian otomatis penuh saat dikirim.

---

## 3. Arsitektur & Teknologi

| Lapisan | Komponen / Teknologi | Keterangan |
|---|---|---|
| **Frontend** | React 19, TypeScript, Tailwind CSS, Lucide Icons | Antarmuka CBT bersih untuk Login, Dashboard Siswa, Pengerjaan Ujian, Guru & Admin |
| **Backend API** | Node.js / Express TypeScript | REST API dengan isolasi kepemilikan guru, setup gate, & RBAC ketat |
| **Database** | Supabase PostgreSQL (`@supabase/supabase-js`) | 21 tabel relasional dengan RLS aktif, penyimpanan gambar soal, & backup/restore |
| **Keamanan** | Bcrypt, JWT + HttpOnly Refresh Cookie, Rate Limit | Perlindungan XSS, Clickjacking, Brute-force, Atomic Submit, & Stale Autosave |

---

## 4. Menjalankan Aplikasi & Pengujian

### Menjalankan Secara Lokal
```bash
npm install
npm run dev
```
Aplikasi berjalan di `http://localhost:3000`.

### Menjalankan Automated Tests
```bash
npm test
```

---

## 5. Endpoint REST API Utama

- **Setup & Auth (`/api/auth`)**: `GET /setup-status`, `POST /initial-setup`, `POST /login`, `POST /student-exam-login`, `POST /refresh`, `POST /logout`, `GET /me`
- **Pengguna (`/api/users`)** *(Admin)*: `GET /`, `POST /`, `POST /import`, `GET /export`, `PUT /:id`, `PATCH /:id/status`, `POST /:id/reset-password`, `DELETE /:id`
- **Kelas & Jurusan (`/api/classes`, `/api/departments`, `/api/subjects`)**
- **Bank Soal (`/api/questions`, `/api/uploads/question-image`)**: `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET /:id/answer-key`, `PUT /:id/answer-key`
- **Paket Ujian (`/api/exams`)**: `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/lock`, `GET /:id/item-analysis`
- **Jadwal & Pengerjaan**: `GET/POST/PUT/DELETE /api/schedules`, `POST /api/schedules/:id/start`, `POST /api/attempts/:id/answer`, `POST /api/attempts/:id/submit`
- **Hasil, Pengumuman & Backup**: `GET /api/exam-results`, `POST /api/exam-results/:id/publish`, `GET /api/reports/exam-results`, `GET/POST/PUT/DELETE /api/announcements`, `GET/POST /api/admin/backups`, `POST /api/admin/restore`

---

*Hak Cipta © 2026 SMK Negeri 46 Jakarta — CBT 46.*
