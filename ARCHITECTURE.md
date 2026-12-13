# ARCHITECTURE — Smart Clinic System

## 1. Arsitektur 3-Tier

```mermaid
flowchart LR
  P[Pasien / Resepsionis] -->|Blade UI, Fetch/Axios, HTTPS| W[Laravel Web + REST API]
  W --> R[Middleware: auth, role, policy, validation]
  R --> C[Controllers / Form Requests]
  C --> S[Application Services]
  S --> M[Eloquent Models / Repositories bila dibutuhkan]
  M -->|InnoDB, transaction, row lock| DB[(MySQL: smart_clinic)]
  S --> L[Audit / Reservation Logs]
  W --> UI[Blade + Bootstrap 5 + SweetAlert2 + Chart.js]
```

Client tidak mengakses database langsung. Browser memakai endpoint Laravel; Controller memvalidasi dan mendelegasikan operasi bisnis ke Service; Eloquent berinteraksi dengan MySQL. Blade dapat menggunakan endpoint JSON untuk alur interaktif.

## 2. Batas lapisan dan struktur Laravel
- `routes/web.php`: halaman Blade dan session middleware.
- `routes/api.php`: REST JSON, versi API `/api/v1` bila sesuai versi Laravel yang terpasang.
- `app/Http/Controllers`: orkestrasi HTTP, response, dan delegasi; tanpa aturan transaksi kompleks.
- `app/Http/Requests`: validasi dan otorisasi input.
- `app/Services`: reservasi, jadwal, antrean, pasien, rekam medis.
- `app/Models`: relasi Eloquent, casts, scopes; hindari logika bisnis besar.
- `app/Policies` dan middleware: role, ownership, kemampuan klinis.
- `database/migrations`, `database/seeders`, `tests/Feature`, `tests/Unit`.
- `resources/views`, `resources/js`, `resources/css`: presentation.
Nama/struktur final menyesuaikan versi dan konvensi repo yang ada.

## 3. ERD konseptual

```mermaid
erDiagram
  USERS ||--o| PATIENTS : has
  DOCTORS ||--o{ SCHEDULES : owns
  SERVICES ||--o{ SCHEDULES : classifies
  SCHEDULES ||--o{ SCHEDULE_SLOTS : contains
  DOCTORS ||--o{ QUEUE_COUNTERS : sequences
  PATIENTS ||--o{ RESERVATIONS : books
  SCHEDULE_SLOTS ||--o{ RESERVATIONS : allocates
  RESERVATIONS ||--o| QUEUES : creates
  RESERVATIONS ||--o| MEDICAL_RECORDS : documents
  RESERVATIONS ||--o{ RESERVATION_LOGS : audits
  USERS ||--o{ RESERVATION_LOGS : performs
  USERS ||--o{ MEDICAL_RECORDS : authors

  USERS {
    bigint id PK
    string name
    string email UK
    string password
    string role
  }
  PATIENTS {
    bigint id PK
    bigint user_id FK
    string nik UK
    string full_name
    string gender
    date birth_date
    string phone
  }
  DOCTORS {
    bigint id PK
    string name
    string sip UK
    string specialty
    boolean is_active
  }
  SERVICES {
    bigint id PK
    string name UK
    boolean is_active
  }
  SCHEDULES {
    bigint id PK
    bigint doctor_id FK
    bigint service_id FK
    datetime starts_at
    datetime ends_at
    unsigned smallint slot_duration_minutes
    boolean is_active
  }
  SCHEDULE_SLOTS {
    bigint id PK
    bigint schedule_id FK
    datetime starts_at
    datetime ends_at
    unsigned smallint capacity
    boolean is_active
  }
  RESERVATIONS {
    bigint id PK
    bigint patient_id FK
    bigint schedule_slot_id FK
    string code UK
    string status
    string complaint
    string idempotency_key
  }
  QUEUE_COUNTERS {
    bigint id PK
    bigint doctor_id FK
    date queue_date
    unsigned integer last_number
  }
  QUEUES {
    bigint id PK
    bigint reservation_id FK_UK
    date queue_date
    unsigned integer number
    string status
  }
  MEDICAL_RECORDS {
    bigint id PK
    bigint reservation_id FK_UK
    bigint author_user_id FK
    text anamnesis
    text diagnosis
    text treatment
  }
  RESERVATION_LOGS {
    bigint id PK
    bigint reservation_id FK
    bigint actor_user_id FK
    string action
    json changes
    datetime created_at
  }
```

Role resepsionis disimpan pada `users.role`; tidak ada tabel profil petugas terpisah pada skema awal. Hindari menyimpan data akun ganda. Soft delete tidak boleh menghapus jejak medis/reservasi; gunakan status aktif/arsip.

## 4. Skema dan constraint
- `users`: PK, unique email, role terbatas, password hash, timestamps.
- `patients`: unique `user_id` dan NIK; FK user; indeks nama/telepon untuk pencarian.
- `doctors`: unique SIP, indeks status/nama.
- `services`: unique nama/kode dan indeks status.
- `schedules`: FK dokter/layanan; rentang mulai sebelum selesai, durasi positif; indeks `(doctor_id, starts_at, ends_at, is_active)`. Tumpang tindih jadwal harus dicegah pada Service dengan lock baris dokter ketika membuat/mengubah blok.
- `schedule_slots`: FK jadwal; slot waktu eksplisit dengan kapasitas; unique `(schedule_id, starts_at)`, check constraint MySQL untuk waktu valid dan kapasitas positif. Baris ini adalah pemilik kuota dan objek yang dikunci saat reservasi.
- `reservations`: FK pasien/slot; unique kode; indeks `(schedule_slot_id, status)`, `(patient_id, created_at)`. Idempotency key unique per pasien dan nullable. Status awal `pending` sementara; keputusan bisnis akhir belum disetujui.
- `queue_counters`: unique `(doctor_id, queue_date)`; baris counter dikunci untuk memberikan nomor antrean harian berurutan per dokter meskipun reservasi berasal dari slot berbeda.
- `queues`: unique reservation_id; unique `(queue_date, doctor_id, number)`, indeks tanggal/status/dokter.
- `medical_records`: unique reservation_id, FK penulis; indeks pasien/dokter melalui relasi dan timestamp sesuai kebutuhan.
- `reservation_logs`: FK reservasi dan actor; indeks `(reservation_id, created_at)`; audit append-only melalui aplikasi.
- Seluruh tabel InnoDB; gunakan FK restrictive untuk data klinis dan kebijakan cascade hanya untuk data yang benar-benar aman.

### Kuota
Satu baris `schedules` mewakili blok praktik; tabel `schedule_slots` berisi slot waktu aktual dan kapasitas untuk setiap slot. Reservasi menunjuk langsung ke slot. Lock pada baris `schedule_slots` menjadi sumber serialisasi kuota. Nomor antrean memakai `queue_counters` terpisah agar dua booking pada slot berbeda untuk dokter/tanggal yang sama tetap memperoleh nomor unik.

## 5. Transaksi reservasi dan anti double-booking
1. Validasi format request pada Form Request; jangan percaya availability dari klien.
2. Mulai `DB::transaction()`.
3. Ambil `ScheduleSlot` berdasar ID dengan `lockForUpdate()`; baris ini memegang kuota.
4. Validasi slot/jadwal aktif, dokter aktif, waktu belum lewat, dan kebijakan layanan.
5. Periksa idempotency key dan reservasi aktif pasien.
6. Hitung ulang jumlah reservasi berstatus aktif di bawah lock; jika `count >= capacity`, lempar konflik domain.
7. Lock `queue_counters` untuk pasangan dokter/tanggal dalam urutan konsisten; naikkan nomor berikutnya.
8. Buat reservasi, antrean, dan audit log di transaksi yang sama.
9. Commit otomatis ketika closure sukses; exception menyebabkan rollback. Kirim notifikasi hanya setelah commit.
10. Map konflik kapasitas/unique yang teridentifikasi ke HTTP 409; jangan mengubah semua kegagalan database menjadi konflik.

Kunci hanya baris kapasitas yang relevan. Reservasi/cancel/reschedule mengikuti urutan slot lalu counter untuk menghindari deadlock. Perubahan rentang jadwal harus mengunci baris dokter sebelum memeriksa overlap, sehingga dua penulis jadwal tidak lolos bersamaan. Lock timeout/deadlock ditangani dengan retry terbatas hanya bila transaksi aman diulang.

Unique constraint diperlukan untuk kode reservasi, idempotensi, antrean per scope, dan satu antrean/rekam medis per reservasi. Unique constraint parsial untuk status aktif tidak portabel di MySQL; jangan mengklaim ada perlindungan DB yang tidak benar-benar diterapkan.

## 6. Alur data
### Ketersediaan
`GET /api/v1/available-slots?doctor_id=&date=` → policy/validasi → query jadwal aktif → hitung reservasi aktif → JSON slot dan sisa kapasitas. Data ini hanya snapshot.

### Reservasi
Browser → endpoint terautentikasi → Form Request → ReservationController → ReservationService → transaksi dan lock jadwal → validasi ulang + insert reservation/queue/log → commit → response bukti. Exception sebelum commit me-rollback semua insert.

## 7. REST API awal
Response sukses konsisten: `{"data": ..., "meta": ...}`. Error konsisten: `{"error":{"code":"...","message":"...","details":...}}`; tanpa stack trace atau data sensitif. Gunakan status 200/201/204, 401, 403, 404, 409, 422, 429 sesuai kasus.

| Method | Endpoint | Akses / tujuan |
|---|---|---|
| POST | `/api/v1/register` | Publik; membuat akun pasien dan profil atomik |
| POST | `/api/v1/login` | Publik; 5 percobaan/menit, menghasilkan Sanctum bearer token (60 menit) |
| POST | `/api/v1/logout` | Bearer token terautentikasi; menghapus token yang sedang digunakan |
| GET/POST | `/api/v1/patients`, `/api/v1/patients/{id}` | Receptionist; pasien hanya profil sendiri |
| GET | `/api/v1/doctors`, `/api/v1/doctors/{id}` | Pengguna terautentikasi atau katalog publik sesuai keputusan |
| GET | `/api/v1/doctors/{id}/schedules`, `/api/v1/available-slots` | Jadwal dan snapshot ketersediaan |
| POST/PUT | `/api/v1/schedules`, `/api/v1/schedules/{id}` | Receptionist |
| POST/GET | `/api/v1/reservations`, `/api/v1/reservations/{id}` | Pasien pemilik / receptionist sesuai policy |
| PATCH | `/api/v1/reservations/{id}/cancel` | Pasien pemilik atau petugas berwenang |
| GET | `/api/v1/queues` | Receptionist; filter tanggal/dokter/status |
| PATCH | `/api/v1/queues/{id}/call`, `/complete` | Receptionist; transisi status tervalidasi |
| GET/POST | `/api/v1/medical-records/{id}`, `/api/v1/medical-records` | Role dan ownership/policy ketat |

Contoh request register (gunakan kata sandi sendiri, jangan pakai contoh ini di sistem nyata): `{"name":"Nama Pasien","email":"pasien@example.test","password":"<minimal-12-karakter>","password_confirmation":"<minimal-12-karakter>","nik":"<16-digit-NIK>","full_name":"Nama Pasien","gender":"female","birth_date":"1990-01-01","phone":"+6281234567890","address":"Alamat"}`. Response `201` memuat identitas akun minimal dan ID/nama profil; NIK dan kata sandi tidak dikembalikan. Login sukses `200` mengembalikan bearer token satu kali bersama `user` aman; token kedaluwarsa setelah 60 menit. Kredensial salah menghasilkan `401` dengan pesan generik; validasi menghasilkan `422`.

Contoh request reservasi: `{"schedule_slot_id":42,"complaint":"Demam sejak kemarin","idempotency_key":"client-generated-uuid"}`. Sukses `201`: `{"data":{"code":"SC-...","status":"pending","queue":{"date":"YYYY-MM-DD","number":3}}}`. Penuh `409`: `{"error":{"code":"SLOT_UNAVAILABLE","message":"Maaf, jadwal yang Anda pilih baru saja dipesan pasien lain. Silakan pilih jadwal lainnya."}}`.

## 8. Pengujian arsitektur
Gunakan unit test untuk aturan domain dan Feature test untuk HTTP/authorization/database. Test konkurensi perlu dijalankan pada MySQL/InnoDB terisolasi dengan dua koneksi/proses paralel; SQLite tidak membuktikan row-level locking MySQL. Assert tepat satu reservasi dan satu antrean aktif, satu respons sukses dan satu 409, serta tidak ada data parsial. Simpan output uji aktual sebagai bukti, bukan contoh yang dibuat-buat.
