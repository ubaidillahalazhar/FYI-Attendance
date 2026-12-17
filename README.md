# GeoAttend HR — Web-Based Attendance System with Geofencing

Satu aplikasi Laravel yang juga menyajikan frontend React:
- **Frontend:** React.js + Tailwind CSS + Lucide Icons, di `resources/js` (di-bundle oleh Vite lewat `laravel-vite-plugin`)
- **Backend:** Laravel 12 REST API (Haversine Geofencing validation)
- **Database:** PostgreSQL 16

---

## Struktur Folder

```text
FYI-Attendance/
├── app/
│   ├── Http/Controllers/Api/     # AttendanceController, OvertimeController, EmployeeController, AuthController
│   ├── Http/Resources/           # AttendanceReportResource (mapping 20 kolom tabel)
│   ├── Models/                   # Employee, Shift, Attendance, OvertimeRequest, User
│   └── Services/                 # GeofenceService, AttendanceCalculatorService
├── config/geofence.php           # Koordinat kantor & radius (meter)
├── database/
│   ├── migrations/               # Migrasi tabel PostgreSQL
│   ├── seeders/                  # Seeder karyawan, shift, akun login, & riwayat absensi 1 bulan
│   └── schema.sql                # Raw PostgreSQL DDL + sample data
├── resources/
│   ├── js/                       # Frontend React
│   │   ├── main.jsx              # Entry Vite
│   │   ├── components/           # common/, employee/, admin/
│   │   ├── data/                 # Mock data (mode demo)
│   │   ├── services/api.js       # API client (fetch ke /api)
│   │   └── utils/                # Geofence Haversine, Time Calculator, Excel Exporter
│   ├── css/app.css               # Tailwind
│   └── views/app.blade.php       # Halaman yang memuat React
├── routes/
│   ├── api.php                   # Endpoint REST API
│   └── web.php                   # "/" → app.blade.php
├── tests/                        # PHPUnit
├── docker-compose.yml            # PostgreSQL 16 + pgAdmin container
├── package.json  vite.config.js  tailwind.config.js
└── composer.json
```

---

## Cara Menjalankan Proyek

### 1. Setup Database (PostgreSQL)

**Opsi A — Menggunakan Docker Compose (Direkomendasikan):**
```bash
docker compose up -d
```
PostgreSQL akan berjalan di `localhost:5432` dengan kredensial:
- Database: `geoattend_hr`
- Username: `postgres`
- Password: `postgres_password`

**Opsi B — PostgreSQL Lokal:**
Buat database bernama `geoattend_hr`, lalu jalankan migrasi Laravel (langkah 2: `php artisan migrate --seed`). Migrasi wajib karena tabel `users`, `personal_access_tokens`, dan `cache` tidak ada di `database/schema.sql`.

---

### 2. Setup Aplikasi

Butuh PHP 8.4+, Composer, dan Node.js. Pastikan database `geoattend_hr` (dan `geoattend_hr_test` untuk `php artisan test`) sudah dibuat.

```bash
composer install
npm install
cp .env.example .env      # sesuaikan koneksi PostgreSQL & koordinat kantor (OFFICE_*)
php artisan key:generate
php artisan migrate --seed
```

**Development** (dua terminal, atau `composer run dev` untuk menjalankan semuanya sekaligus):
```bash
php artisan serve         # http://localhost:8000
npm run dev               # Vite dev server (hot reload React)
```
Buka `http://localhost:8000`. Halaman dan API (`/api`) ada di alamat yang sama.

**Production:** `npm run build` (hasilnya di `public/build`), lalu cukup jalankan Laravel.

> **Catatan Mode Demo vs Mode API:**
> `VITE_USE_MOCK=true` di `.env` menjalankan UI dengan data mock tanpa memanggil API (login dilewati). Default `false`: login dan data memakai Laravel + PostgreSQL.
> Koordinat kantor untuk frontend (`VITE_OFFICE_*`) otomatis diambil dari `OFFICE_*`, jadi cukup diubah di satu tempat.
> Setelah mengubah variabel `VITE_*`, jalankan ulang `npm run dev` / `npm run build`.

---

## Akun Login (Seed)

| Role | Email | Password |
| :--- | :--- | :--- |
| `hr` | `hr@company.co.id` | `password` |
| `peserta` | `budi.santoso@company.co.id` | `password` |
| `peserta` | `siti.rahmawati@company.co.id` | `password` |
| `peserta` | `andi.pratama@company.co.id` | `password` |
| `peserta` | `dewi.lestari@company.co.id` | `password` |
| `peserta` | `reza.mahendra@company.co.id` | `password` |
| `peserta` | `nadia.kusuma@company.co.id` | `password` |

Setiap karyawan seed punya akun `peserta` dengan email karyawan tersebut. **Ganti password di production.** Login peserta hanya berhasil bila karyawan terkait aktif.

## Daftar Endpoint API Laravel

Semua endpoint non-publik memerlukan header `Authorization: Bearer <token>` (token dari `/api/login`).

| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | publik | Cek status API |
| `POST` | `/api/login` | publik | **Baru.** Login, mengembalikan token |
| `POST` | `/api/logout` | login | **Baru.** Cabut token saat ini |
| `GET` | `/api/me` | login | **Baru.** Profil user yang sedang login |
| `GET` | `/api/me/attendance` | peserta | **Baru.** Riwayat absensi milik sendiri |
| `POST` | `/api/attendance/clock-in` | peserta | Clock In dengan validasi koordinat GPS (Haversine Geofencing) |
| `POST` | `/api/attendance/clock-out` | peserta | Clock Out dengan kalkulasi otomatis durasi kerja & menit keluar |
| `POST` | `/api/overtime-requests` | peserta | Pengajuan lembur |
| `GET` | `/api/employees` | hr | Daftar seluruh karyawan beserta shift |
| `GET` | `/api/employees/{id}/attendance` | hr | Riwayat absensi 1 bulan untuk 1 karyawan |
| `GET` | `/api/overtime-requests` | hr | Daftar pengajuan lembur |
| `PATCH` | `/api/overtime-requests/{id}/status` | hr | Approval / Reject lembur |
| `GET` | `/api/admin/attendance-report` | hr | Laporan 20 kolom (filter `?search=&month=&date=`) |
| `GET` | `/api/admin/attendance-report/export` | hr | Unduh CSV/Excel (global atau per `employee_id`) |