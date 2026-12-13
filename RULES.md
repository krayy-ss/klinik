# RULES — Smart Clinic System

## Penamaan
- Ikuti PSR-12 dan konvensi Laravel: class PascalCase, method/variable camelCase, tabel plural snake_case, kolom snake_case, migration deskriptif.
- Nama status/role memakai enum/string konstan yang tervalidasi; hindari magic string tersebar.
- Endpoint API diberi versi jika sesuai struktur project, resource plural, dan status HTTP tepat.

## Controller dan service
- Controller hanya menangani HTTP, memanggil Form Request dan Service, lalu membentuk response.
- Aturan bisnis dan transaksi reservasi berada di Service Class; jangan menggandakan aturan antara web/API.
- Gunakan Eloquent relation dan eager loading untuk menghindari N+1. Hindari repository abstrak tanpa kebutuhan.
- Service melempar exception domain yang dipetakan oleh exception handler ke response aman.

## Validasi
- Validasi dilakukan di backend untuk setiap input, termasuk ID resource, tanggal, kapasitas, status, dan transisi.
- Form Request memvalidasi format dan otorisasi; Service tetap memeriksa invariants yang dapat berubah akibat konkurensi.
- Jangan percaya role, user_id, harga/kuota, status, atau identitas pasien yang dikirim klien tanpa policy dan validasi.
- Normalisasi NIK/telepon/email sebelum simpan; jangan mengubah nilai identitas secara ambigu.

## Database
- Gunakan MySQL InnoDB, PK/FK, unique constraint, indeks untuk foreign key/filter pencarian, dan tipe sesuai domain.
- Hindari hard-delete data reservasi, antrean, audit, dan medis. Gunakan status arsip/nonaktif dan kebijakan retensi yang disetujui.
- Simpan waktu secara konsisten (UTC di penyimpanan bila stack mendukung; konversi zona tampilan secara eksplisit).
- Pastikan FK dan migration dapat dijalankan ulang pada database kosong; seeder tidak memuat kredensial/identitas nyata.

## Transaksi dan locking
- Operasi alokasi/cancel/reschedule kapasitas wajib memakai satu `DB::transaction()`.
- Lock baris kapasitas relevan dengan `lockForUpdate()` sebelum menghitung ulang jumlah reservasi aktif.
- Revalidasi status jadwal/dokter, tanggal, kepemilikan, kapasitas, dan idempotensi di dalam transaksi.
- Simpan reservation, queue, dan log yang diwajibkan dalam transaksi yang sama. Exception harus menyebabkan rollback penuh.
- Gunakan urutan lock konsisten, transaksi singkat, dan jangan menahan lock saat memanggil API/email.
- Unique constraint merupakan pertahanan tambahan, bukan pengganti lock. Jangan menganggap SQLite test membuktikan perilaku InnoDB.
- Tangani deadlock/lock timeout dengan retry terbatas dan hanya pada operasi idempoten; jangan menyembunyikan error database.

## Keamanan dan otorisasi
- Terapkan autentikasi dan Policy/Gate di server pada setiap resource; pasien hanya mengakses data sendiri.
- Simpan password dengan hasher Laravel; gunakan session/CSRF untuk Blade dan mekanisme token yang disetujui untuk API.
- Lindungi dari mass assignment dengan `$fillable`/`$guarded` yang disengaja, validasi, rate limit login/registrasi, dan gunakan HTTPS di deployment.
- Jangan mengembalikan password, token, NIK penuh, atau field medis yang tidak diperlukan. Masking identitas saat pencarian bila sesuai.
- Jangan memasukkan credential, data pasien nyata, atau secret ke source control, seeder, response, atau log.

## Hak akses rekam medis
- Batasi akses melalui policy dan role yang jelas; UI bukan batas keamanan.
- Setiap pembuatan/perubahan/pembatalan penting dicatat dengan actor dan waktu.
- Audit bersifat append-only pada jalur aplikasi; hindari menyalin isi medis lengkap ke log umum.

## Error dan response
- Gunakan JSON envelope yang konsisten untuk API; validasi menghasilkan 422, tanpa autentikasi 401, dilarang 403, tidak ada 404, konflik kapasitas/status 409, rate limit 429.
- Pesan bagi pasien informatif tetapi tidak mengungkap detail internal/database.
- Jangan tangkap exception luas lalu mengembalikan sukses. Log error server dengan correlation ID dan data sensitif disamarkan.

## Audit dan kualitas
- Log perubahan menyertakan entity, actor, aksi, timestamp, dan perubahan minimal yang diperlukan.
- Buat test untuk aturan, policy, status, rollback, idempotensi, dan konkurensi kritis.
- Jalankan formatter, test relevan, migration test, dan review diff sebelum menyatakan pekerjaan selesai.
- Jangan menampilkan bukti test atau angka hasil yang belum benar-benar diperoleh dari eksekusi.
