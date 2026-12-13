# Panduan & Bukti Pengujian

Dokumen ini mencatat cara menjalankan pengujian dan hasil yang benar-benar dieksekusi pada lingkungan pengembangan.

## Lingkungan uji aktual

| Komponen | Nilai |
| --- | --- |
| OS | Windows |
| PHP CLI | 8.5.5 |
| Laravel | 13.x |
| Database aplikasi | MariaDB 10.4.32 (XAMPP), engine InnoDB, database `smart_clinic` |
| Database PHPUnit | SQLite in-memory (`phpunit.xml`) |
| Browser uji | Chromium via Playwright (skrip di luar repositori) |
| Server uji | `php artisan serve` port 8010 dan 8011 |

Catatan: Apache bawaan XAMPP memakai PHP 8.2 sehingga tidak dapat menjalankan dependensi Laravel 13; aplikasi dijalankan dengan PHP CLI 8.5 melalui `php artisan serve`.

## 1. Suite PHPUnit

```bash
php artisan test
```

Hasil eksekusi terakhir:

```text
tests: 43, passed: 42, skipped: 1, assertions: 271
```

Satu test dilewati karena memeriksa `CHECK` constraint MySQL yang tidak ditegakkan SQLite; constraint tersebut tetap dibuat dan diverifikasi melalui migrasi MySQL/MariaDB.

Cakupan utama (`tests/Feature/ClinicApiTest.php`):

- Registrasi publik selalu `patient`; provisioning resepsionis hanya lewat CLI.
- Pasien tidak dapat mengelola jadwal, membaca pasien lain, atau mengakses laporan/rekam medis orang lain.
- Pembuatan jadwal menghasilkan slot otomatis; jadwal tumpang tindih dan jadwal lampau ditolak.
- Ketersediaan hanya menghitung reservasi aktif.
- Reservasi sukses membuat kode, nomor antrean, dan audit secara atomik.
- Kuota terakhir menghasilkan `409` dengan pesan wajib.
- Idempotency key tidak menduplikasi reservasi/antrean.
- Reservasi ganda pasien pada slot yang sama ditolak.
- Kegagalan pembuatan antrean membatalkan seluruh transaksi (tanpa reservasi/audit parsial).
- Pembatalan membebaskan kuota dan membatalkan antrean.
- Verifikasi reservasi oleh resepsionis, termasuk penolakan transisi ganda dan akses pasien.
- Pembuatan pasien oleh resepsionis dan penolakan bagi pasien.
- Ringkasan laporan menghitung kapasitas, reservasi aktif, dan sisa kuota.
- Indeks rekam medis hanya untuk resepsionis dan dapat dicari.
- Transisi antrean dan alur rekam medis.
- Perubahan waktu jadwal bereservasi ditolak; penonaktifan diizinkan.
- Rate limit endpoint terautentikasi (120/menit).

## 2. Formatter

```bash
vendor/bin/pint --test
```

Hasil: **lulus** setelah `vendor/bin/pint` dijalankan pada seluruh berkas PHP.

## 3. Migrasi bersih + seeder

Dijalankan pada database sementara `smart_clinic_smoke` (MariaDB 10.4.32):

```powershell
$env:DB_DATABASE='smart_clinic_smoke'
php artisan migrate:fresh --seed --force
Remove-Item Env:DB_DATABASE
```

Hasil: seluruh migrasi (`users`, `cache`, `jobs`, `clinic domain`, `personal_access_tokens`) dan `ClinicReferenceSeeder` berhasil. Database sementara kemudian dihapus.

## 4. Uji balapan slot (MySQL/InnoDB, dua proses paralel)

`php artisan serve` di Windows hanya satu proses, sehingga dua permintaan HTTP ke satu server tidak benar-benar paralel. Pengujian dilakukan dengan **dua instance aplikasi** (port 8010 dan 8011) yang mengakses database MySQL/MariaDB yang sama, lalu dua pasien mengirim `POST /api/v1/reservations` secara bersamaan untuk slot berkapasitas 1.

Skenario:

1. Resepsionis membuat dokter dan jadwal baru (kapasitas 1, satu slot).
2. Dua pasien terdaftar dan login.
3. Kedua permintaan dikirim bersamaan melalui `Promise.all`.
4. Verifikasi dilakukan lewat API: daftar reservasi, nomor antrean, dan sisa kuota.

Output aktual:

```json
{
  "requests": {
    "a": { "status": 201, "code": "SC-20270118-RMC8B2" },
    "b": { "status": 409, "code": "SLOT_UNAVAILABLE" }
  },
  "persisted": { "reservations": 1, "queueNumbers": [1] },
  "availability": { "capacity": 1, "used": 1, "remaining": 0, "is_full": true },
  "checks": {
    "exactly one HTTP 201": true,
    "conflict uses required 409 message": true,
    "conflict error code SLOT_UNAVAILABLE": true,
    "exactly one reservation persisted": true,
    "reservation belongs to the winner": true,
    "exactly one queue number assigned": true,
    "slot now full": true
  }
}
```

Kesimpulan: tepat satu reservasi berhasil, satu ditolak `409` dengan pesan wajib, tidak ada kuota negatif, dan tidak ada antrean ganda.

### Variasi banyak pemesan (4 permintaan paralel)

Empat pasien berbeda memesan slot terakhir yang sama secara bersamaan melalui dua instance server. Output aktual:

```json
{
  "requests": [
    { "attempt": 1, "status": 201, "code": "SC-20270119-OIXPJW" },
    { "attempt": 2, "status": 409, "code": "SLOT_UNAVAILABLE" },
    { "attempt": 3, "status": 409, "code": "SLOT_UNAVAILABLE" },
    { "attempt": 4, "status": 409, "code": "SLOT_UNAVAILABLE" }
  ],
  "persisted": { "reservations": 1, "queueNumbers": [1] },
  "checks": {
    "exactly one winner out of four parallel requests": true,
    "all conflicts use required message": true,
    "exactly one reservation persisted": true,
    "persisted reservation is the winner": true,
    "single queue number 1": true,
    "slot is full": true
  }
}
```

Kesimpulan: dengan empat pemesan paralel pada kapasitas 1, tepat satu berhasil dan tiga menerima `409`; hanya satu nomor antrean yang dibuat.

### Dua resepsionis memverifikasi reservasi yang sama

Dua permintaan `PATCH /reservations/{id}/confirm` dikirim bersamaan melalui dua instance server. Output aktual:

```json
{
  "statuses": [200, 409],
  "codes": ["confirmed", "INVALID_STATUS_TRANSITION"],
  "finalStatus": "confirmed",
  "checks": {
    "exactly one verification wins": true,
    "loser gets INVALID_STATUS_TRANSITION": true,
    "reservation ends confirmed exactly once": true
  }
}
```

## 5. Uji UI browser (Playwright, Chromium)

### Smoke test UI (`ui-smoke.js`)

Hasil sebelumnya: **26/26 pemeriksaan lulus**, tanpa error konsol. Mencakup landing page, login/registrasi, navigasi berbasis peran, pemuatan jadwal, dan elemen utama dashboard.

### Alur resepsionis (`receptionist-flow.js`)

Hasil terakhir:

```text
PASS - Receptionist creates patient :: status=201
PASS - Receptionist sees bookable slots :: count=3
PASS - Patient search returns results :: count=1
PASS - Receptionist booking succeeds
PASS - New reservation found :: {"id":5,"queueId":5,"status":"pending"}
PASS - Queue call and start executed
PASS - Medical record button available
PASS - Medical record saved and page reloads
PASS - Medical record listed

Errors: (none)
9/9 checks passed.
```

Alur yang diuji: login resepsionis → buat pasien baru → pilih slot → buat reservasi atas nama pasien → panggil dan mulai antrean → simpan rekam medis → cari rekam medis. Tidak ada error konsol; tombol rekam medis kini membuka form langsung bila reservasi belum memiliki rekam medis sehingga tidak memicu `404` yang tidak perlu.

## 6. Pemeriksaan manual API terhadap database nyata

Sebelumnya dilakukan verifikasi langsung pada `smart_clinic`: registrasi, login, ketersediaan, pemesanan, verifikasi resepsionis, panggil antrean, dan ringkasan laporan berjalan sesuai kontrak.

## Batasan yang belum diuji

- Pengujian pada MySQL 8 Oracle (lingkungan lokal memakai MariaDB 10.4.32 yang kompatibel); constraint MySQL-spesifik sudah dibuat saat migrasi.
- Uji beban/performa dan audit keamanan formal di luar cakupan tugas ini.
- Skrip Playwright tidak disertakan dalam repositori karena berada di folder sementara pengembangan.
