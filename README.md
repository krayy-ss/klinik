# Smart Clinic System

Sistem reservasi klinik berbasis Laravel: pasien dapat melihat jadwal dan memesan slot, resepsionis mengelola pasien, jadwal, verifikasi reservasi, antrean, rekam medis, dan laporan harian.

Dokumen pendukung:

- [`REQUIREMENTS.md`](REQUIREMENTS.md) — kebutuhan, aturan bisnis, dan kriteria penerimaan.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — rancangan 3-tier, ERD, dan rancangan API.
- [`RULES.md`](RULES.md) — aturan kerja pengembangan.
- [`TASKS.md`](TASKS.md) — status pengerjaan.
- [`docs/API.md`](docs/API.md) — referensi endpoint REST.
- [`docs/TESTING.md`](docs/TESTING.md) — cara dan bukti pengujian.

## Teknologi

- PHP 8.4.1+ (diuji pada PHP 8.5.5) dengan ekstensi `pdo_mysql`.
- Laravel 13 + Laravel Sanctum (bearer token, masa berlaku 60 menit).
- MySQL 8 / MariaDB 10.4 dengan engine InnoDB.
- Antarmuka Blade + JavaScript tanpa build step; aset berada di `public/`.

## Prasyarat

- PHP 8.4.1 atau lebih baru, Composer, dan MySQL/MariaDB yang berjalan.
- Tidak perlu Node.js untuk menjalankan aplikasi (UI memakai JavaScript murni).
- Node.js hanya diperlukan bila ingin menjalankan skrip uji browser Playwright di luar repositori.

## Instalasi

```bash
composer install
copy .env.example .env          # Windows
# cp .env.example .env          # Linux/macOS
php artisan key:generate
```

Buat database (InnoDB, `utf8mb4`):

```sql
CREATE DATABASE smart_clinic CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Sesuaikan `.env`:

```dotenv
APP_URL=http://127.0.0.1:8000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=smart_clinic
DB_USERNAME=root
DB_PASSWORD=

SANCTUM_EXPIRATION=60
CLINIC_TIMEZONE=Asia/Jakarta
CLINIC_CANCELLATION_DEADLINE=120
```

Jalankan migrasi dan data referensi demo (dokter, layanan, jadwal; **tidak** membuat akun/kredensial — seeder tidak menambah baris pada tabel `users`):

```bash
php artisan migrate --seed
```

Buat akun resepsionis hanya melalui jalur internal CLI (registrasi publik selalu membuat akun `patient`). Perintah akan meminta password secara aman bila `--password` tidak diberikan:

```bash
php artisan clinic:create-receptionist "Resepsionis Demo" resepsionis@example.test
```

Password wajib minimal 12 karakter. Jangan memakai kredensial lama `receptionist@clinic.test` / `password`: akun itu tidak lagi dibuat oleh seeder. Bila akun tersebut ada di database dari instalasi lama, rotasi atau hapus sesuai prosedur; perintah ini tidak menghapus data pengguna secara otomatis.

Jalankan aplikasi:

```bash
php artisan serve
```

- Landing page: <http://127.0.0.1:8000/>
- Aplikasi (login/registrasi pasien, dashboard resepsionis): <http://127.0.0.1:8000/app>

Akun pasien dapat dibuat dari halaman registrasi aplikasi.

## Konfigurasi klinik

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `CLINIC_TIMEZONE` | `Asia/Jakarta` | Zona waktu operasional klinik. |
| `CLINIC_CANCELLATION_DEADLINE` | `120` | Batas (menit) sebelum slot dimulai saat pasien masih boleh membatalkan sendiri. Resepsionis dapat melakukan override. |
| `SANCTUM_EXPIRATION` | `60` | Masa berlaku token API dalam menit. |

Status reservasi aktif yang mengonsumsi kuota: `pending`, `confirmed`, `checked_in`, `in_progress`. Status terminal: `cancelled`, `completed`, `no_show`.

## Menjalankan pengujian

```bash
php artisan test
vendor/bin/pint --test
```

Suite PHPUnit memakai SQLite in-memory. Uji integritas MySQL/InnoDB dan uji browser dijalankan terpisah; lihat [`docs/TESTING.md`](docs/TESTING.md).

## Struktur singkat

```text
app/
  Http/Controllers/Api/   endpoint REST
  Http/Requests/          validasi request
  Http/Resources/         bentuk response API
  Models/                 model Eloquent
  Policies/               otorisasi per peran/kepemilikan
  Services/               logika transaksi (reservasi, jadwal, antrean, rekam medis)
config/clinic.php         aturan operasional klinik
public/js/app.js          UI aplikasi (memanggil REST API)
routes/api.php            seluruh route /api/v1
tests/Feature             pengujian API dan aturan bisnis
```

## Catatan operasional

- `php artisan serve` di Windows berjalan satu proses sehingga tidak cocok untuk mengukur concurrency benar-benar paralel. Uji balapan slot dilakukan dengan dua instance server pada port berbeda terhadap database MySQL/MariaDB yang sama (lihat `docs/TESTING.md`).
- Jangan menjalankan `migrate:fresh` pada database yang berisi data nyata.
- Log aplikasi tidak mencatat isi rekam medis; audit reservasi hanya menyimpan status dan referensi slot/antrean.
