# Referensi API — Smart Clinic System

Base URL: `/api/v1`. Semua respons JSON.

## Autentikasi

Endpoint selain `register` dan `login` memerlukan header:

```http
Authorization: Bearer <token>
Accept: application/json
```

Token diterbitkan saat login, berlaku 60 menit (`SANCTUM_EXPIRATION`), dan dicabut saat logout.

| Batas | Nilai |
| --- | --- |
| Login | 5 permintaan/menit per IP |
| Register | 10 permintaan/menit per IP |
| Endpoint terautentikasi | 120 permintaan/menit per pengguna/IP |

## Format respons

Sukses (tunggal):

```json
{ "data": { "id": 1 } }
```

Sukses (koleksi berpaginasi) menambahkan `links` dan `meta` bawaan Laravel Resource.

Error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Data yang dikirim tidak valid.",
    "details": { "nik": ["The nik field must be 16 digits."] }
  }
}
```

| Kode | HTTP | Arti |
| --- | --- | --- |
| `VALIDATION_ERROR` | 422 | Validasi request gagal; `details` berisi pesan per field. |
| `UNAUTHENTICATED` | 401 | Token tidak ada/tidak valid/kedaluwarsa. |
| `INVALID_CREDENTIALS` | 401 | Email atau kata sandi salah. |
| `FORBIDDEN` | 403 | Peran atau kepemilikan tidak mengizinkan aksi. |
| `NOT_FOUND` | 404 | Resource tidak ditemukan. |
| `SLOT_UNAVAILABLE` | 409 | Slot penuh, lampau, dokter nonaktif, atau aturan pembatalan dilanggar. |
| `DUPLICATE_RESERVATION` | 409 | Pasien sudah punya reservasi aktif pada slot yang sama. |
| `INVALID_STATUS_TRANSITION` | 409 | Perubahan status tidak sah. |
| `SCHEDULE_CONFLICT` | 409 | Jadwal dokter tumpang tindih atau jadwal bereservasi diubah waktunya. |
| `TOO_MANY_REQUESTS` | 429 | Melebihi batas laju. |

Pesan konflik kapasitas yang diwajibkan:

> Maaf, jadwal yang Anda pilih baru saja dipesan pasien lain. Silakan pilih jadwal lainnya.

## Autentikasi & profil

### `POST /register`

Membuat akun **pasien** (peran tidak dapat dipilih). Rate limit 10/menit.

```json
{
  "name": "Siti Aminah",
  "email": "siti@example.test",
  "password": "Sandi-kuat-123",
  "password_confirmation": "Sandi-kuat-123",
  "nik": "3201010101010001",
  "full_name": "Siti Aminah",
  "gender": "female",
  "birth_place": "Bandung",
  "birth_date": "1994-02-03",
  "phone": "081234567890",
  "address": "Jl. Merdeka No. 1"
}
```

`201` → `data.user`, `data.patient` (id, full_name).

### `POST /login`

```json
{ "email": "siti@example.test", "password": "Sandi-kuat-123" }
```

`200` → `data.token`, `data.user` (`id`, `name`, `email`, `role`). Rate limit 5/menit.

### `POST /logout`

Mencabut token yang sedang dipakai. `200`.

### `GET /me`

`200` → `data.user`, `data.patient` (null untuk resepsionis tanpa profil pasien).

## Pasien

| Method | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| `GET` | `/patients?q=&page=` | resepsionis | Cari nama/NIK/telepon; NIK dimask. |
| `POST` | `/patients` | resepsionis | Buat pasien baru. |
| `GET` | `/patients/{patient}` | pemilik/resepsionis | Detail pasien. |
| `PUT` | `/patients/{patient}` | pemilik/resepsionis | Ubah data; field opsional. |

Body `POST /patients` sama dengan field pasien pada register (tanpa `name`/`password`). `nik` 16 digit unik, `phone` 8–15 digit dengan awalan `+` opsional, `birth_date` tidak boleh melewati hari ini.

## Dokter & layanan

| Method | Path | Akses |
| --- | --- | --- |
| `GET` | `/doctors?is_active=1&page=` | semua pengguna terautentikasi |
| `GET` | `/doctors/{doctor}` | semua pengguna terautentikasi |
| `POST` | `/doctors` | resepsionis |
| `PUT` | `/doctors/{doctor}` | resepsionis |
| `GET` | `/services?is_active=1&page=` | semua pengguna terautentikasi |
| `GET` | `/services/{service}` | semua pengguna terautentikasi |
| `POST` | `/services` | resepsionis |
| `PUT` | `/services/{service}` | resepsionis |

Body dokter: `name`, `sip` (unik), `specialty`, `phone?`, `is_active?`.
Body layanan: `name` (unik), `code` (unik), `description?`, `is_active?`.

## Jadwal & ketersediaan

| Method | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| `GET` | `/schedules?doctor_id=&date=&is_active=` | semua | Daftar jadwal + slot. |
| `GET` | `/schedules/{schedule}` | semua | Detail jadwal. |
| `GET` | `/doctors/{doctor}/schedules` | semua | Jadwal per dokter. |
| `GET` | `/available-slots?doctor_id=&date=` | semua | Slot dan sisa kuota. |
| `POST` | `/schedules` | resepsionis | Buat jadwal; slot dibuat otomatis. |
| `PUT` | `/schedules/{schedule}` | resepsionis | Ubah jadwal/status. |

Body jadwal:

```json
{
  "doctor_id": 1,
  "service_id": 1,
  "starts_at": "2027-01-18 09:00:00",
  "ends_at": "2027-01-18 12:00:00",
  "slot_duration_minutes": 30,
  "capacity": 2,
  "is_active": true
}
```

`starts_at` harus setelah sekarang; `ends_at` setelah `starts_at`; `capacity` 1–100; durasi slot 5–240 menit. Jadwal yang tumpang tindih untuk dokter yang sama ditolak `409 SCHEDULE_CONFLICT`. Mengubah waktu jadwal yang sudah memiliki reservasi juga ditolak; menonaktifkan jadwal tetap diizinkan.

Respons `available-slots`: `data[]` berisi `id`, `schedule_id`, `starts_at`, `ends_at`, `capacity`, `used`, `remaining`, `is_full`, `service`; disertai `meta.snapshot_at` dan catatan bahwa ketersediaan bukan jaminan alokasi.

## Reservasi

| Method | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| `GET` | `/reservations?status=&doctor_id=&date=&patient_id=` | pasien: miliknya; resepsionis: semua | Daftar reservasi. |
| `POST` | `/reservations` | pasien/resepsionis | Buat reservasi. |
| `GET` | `/reservations/{reservation}` | pemilik/resepsionis | Detail. |
| `PATCH` | `/reservations/{reservation}/cancel` | pemilik/resepsionis | Batalkan. |
| `PATCH` | `/reservations/{reservation}/confirm` | resepsionis | Verifikasi reservasi `pending`. |

Body pembuatan:

```json
{
  "schedule_slot_id": 12,
  "complaint": "Demam sejak kemarin",
  "idempotency_key": "b1d5b5f4-4b3d-4f4e-9d5a-6f7f4c1b2a10",
  "patient_id": 5
}
```

- `idempotency_key` opsional, harus UUID. Permintaan ulang dengan kunci sama mengembalikan reservasi yang sama tanpa membuat antrean baru.
- `patient_id` hanya dipakai resepsionis; pasien selalu memakai profilnya sendiri.
- `complaint` maksimal 2000 karakter.
- Respons `201` memuat `code`, `status` (`pending`), `queue` (`number`, `status` `waiting`), `slot`, dan `has_medical_record`.

Aturan:

- Satu pasien hanya boleh memiliki satu reservasi aktif per slot.
- Kuota dicek ulang di dalam transaksi dengan `lockForUpdate()` pada baris slot.
- Slot penuh menghasilkan `409` dengan pesan wajib di atas.
- Dokter nonaktif, jadwal nonaktif, slot lampau, dan slot nonaktif ditolak `409 SLOT_UNAVAILABLE`.
- Pasien hanya dapat membatalkan sampai `CLINIC_CANCELLATION_DEADLINE` menit sebelum slot; resepsionis dapat override dengan alasan.

Body pembatalan: `{ "reason": "Berhalangan" }` (opsional, maksimal 500 karakter). Pembatalan membebaskan kuota dan membatalkan antrean terkait.

## Antrean

Semua endpoint resepsionis.

| Method | Path | Keterangan |
| --- | --- | --- |
| `GET` | `/queues?date=&doctor_id=&status=` | Daftar antrean per tanggal. |
| `PATCH` | `/queues/{queue}/call` | `waiting` → `called` (reservasi `checked_in`). |
| `PATCH` | `/queues/{queue}/start` | `called` → `in_progress`. |
| `PATCH` | `/queues/{queue}/complete` | `in_progress` → `completed`. |
| `PATCH` | `/queues/{queue}/status` | Transisi umum. |

Body `status`: `called`, `in_progress`, `completed`, `skipped`, atau `cancelled`.

Transisi sah:

```text
waiting     → called | skipped | cancelled
called      → in_progress | skipped | cancelled
in_progress → completed | cancelled
```

Pemetaan status reservasi: `called`→`checked_in`, `in_progress`→`in_progress`, `completed`→`completed`, `skipped`→`no_show`, `cancelled`→`cancelled`.

## Rekam medis

| Method | Path | Akses | Keterangan |
| --- | --- | --- | --- |
| `GET` | `/medical-records?patient_id=&date=&q=` | resepsionis | Daftar, cari nama pasien. |
| `GET` | `/medical-records/{medicalRecord}` | pemilik/resepsionis | Detail. |
| `GET` | `/reservations/{reservation}/medical-record` | pemilik/resepsionis | Rekam medis reservasi; `404` bila belum ada. |
| `POST` | `/medical-records` | resepsionis | Buat rekam medis. |
| `PUT` | `/medical-records/{medicalRecord}` | resepsionis | Perbarui. |

Body:

```json
{
  "reservation_id": 12,
  "anamnesis": "Demam tiga hari",
  "diagnosis": "Observasi",
  "treatment": "Istirahat dan hidrasi",
  "notes": "Kontrol bila memburuk"
}
```

Setiap field teks opsional, maksimal 5000 karakter. Rekam medis hanya dapat dibuat untuk reservasi yang sudah masuk alur layanan; isi medis tidak ditulis ke log audit umum.

## Laporan

### `GET /reports/summary?date=YYYY-MM-DD`

Resepsionis. Default tanggal hari ini.

```json
{
  "data": {
    "date": "2027-01-18",
    "reservations": { "pending": 1, "completed": 2 },
    "queues": { "waiting": 1 },
    "capacity": { "slots": 4, "total": 8, "booked_active": 1, "remaining": 7 },
    "totals": {
      "patients": 10,
      "active_doctors": 3,
      "active_schedules": 5,
      "upcoming_reservations": 4
    }
  }
}
```

## Ringkasan akses

| Resource | Pasien | Resepsionis |
| --- | --- | --- |
| Dokter/layanan/jadwal (baca) | ya | ya |
| Kelola dokter/layanan/jadwal | tidak | ya |
| Pasien | hanya dirinya | semua |
| Reservasi | hanya miliknya; buat/batal | semua; buat/verifikasi/batal |
| Antrean | tidak | ya |
| Rekam medis | hanya miliknya (baca) | ya |
| Laporan | tidak | ya |
