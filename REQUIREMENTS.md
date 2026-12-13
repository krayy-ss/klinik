# REQUIREMENTS — Smart Clinic System

## 1. Deskripsi dan tujuan
Smart Clinic System adalah aplikasi reservasi untuk satu klinik umum. Aplikasi mengelola akun dan identitas pasien, dokter dan jadwal, reservasi, antrean, serta rekam medis dasar. Sasaran utamanya adalah menjaga konsistensi data dan mencegah reservasi melebihi kapasitas ketika permintaan bersamaan.

## 2. Ruang lingkup dan asumsi
- Satu lokasi klinik; zona waktu operasional ditetapkan `Asia/Jakarta` dan harus dapat dikonfigurasi.
- Laravel menyediakan Blade untuk antarmuka dan REST API JSON untuk alur aplikasi. MySQL/InnoDB merupakan target produksi.
Authentication API memakai Laravel Sanctum bearer token; token berakhir setelah 60 menit dan endpoint login dibatasi 5 percobaan/menit per IP. Registrasi publik hanya membuat akun `patient`; peran dari request diabaikan. Provisioning akun resepsionis harus dilakukan melalui proses internal yang terotorisasi, bukan registrasi publik.
- Slot merepresentasikan satu waktu pemeriksaan eksplisit dengan kapasitas pada `schedule_slots`; jadwal praktik (`schedules`) menaungi beberapa slot.
- Satu pasien hanya boleh memiliki satu reservasi aktif pada slot tertentu; perubahan slot tidak mengubah reservasi terkonfirmasi secara diam-diam.
- Skema saat ini memberi reservasi status awal `pending`, yang sementara mengonsumsi kuota. Alur konfirmasi oleh resepsionis masih merupakan asumsi dan perlu persetujuan klinik.
- Status reservasi aktif yang mengonsumsi kuota: `pending`, `confirmed`, `checked_in`, `in_progress`. Status terminal yang membebaskan kuota: `cancelled`, `completed`, `no_show` (aturan final perlu dikonfirmasi klinik).
- Tidak termasuk pembayaran, multi-cabang, resep elektronik, integrasi BPJS/lab, atau diagnosis klinis otomatis.

## 3. Aktor dan hak akses
| Aktor | Hak akses |
|---|---|
| Pasien | Registrasi/login, mengelola profil sendiri, melihat dokter/jadwal/slot, membuat reservasi, melihat dan membatalkan reservasi sendiri sesuai tenggat, melihat rekam medis miliknya yang diizinkan. |
| Resepsionis | Mengelola pasien/dokter/jadwal, mendaftarkan reservasi untuk pasien, memverifikasi reservasi, mengelola antrean, melihat data yang diperlukan untuk pelayanan, mencatat rekam medis sesuai kewenangan. |
| Sistem | Memvalidasi, menetapkan kode dan antrean, mengunci jadwal saat alokasi, mencatat audit, dan menolak operasi tidak sah. |

Resepsionis tidak boleh melihat atau mengubah data di luar kebutuhan pelayanan. Akses perubahan rekam medis dan jadwal harus tercatat. Hak istimewa administrator tidak ditambahkan tanpa kebutuhan yang disetujui.

## 4. Kebutuhan fungsional
### 4.1 Akun dan pasien
- Registrasi pasien membuat akun dan profil pasien terkait; satu akun pasien memiliki satu profil.
- Profil memuat nama, NIK, jenis kelamin, tempat/tanggal lahir, telepon, alamat, dan email.
- NIK unik, email valid, field wajib tervalidasi, dan telepon divalidasi pada backend.
- Reservasi berikutnya menggunakan profil pasien yang sama, bukan membuat identitas baru.
- Resepsionis dapat mencari, melihat, dan memperbarui data pasien sesuai otorisasi.

### 4.2 Dokter dan layanan
- Data dokter memuat nama, SIP unik, kategori/spesialisasi, telepon, dan status aktif.
- Dokter nonaktif tidak menerima reservasi baru; riwayat dan reservasi yang sudah ada tetap terjaga.
- Layanan dapat ditautkan ke dokter/jadwal sesuai model yang disepakati.

### 4.3 Jadwal
- Resepsionis membuat, memperbarui, dan menonaktifkan jadwal dengan tanggal/hari, jam, durasi slot, dan kapasitas positif.
- Jadwal dokter yang sama tidak boleh tumpang tindih.
- Jadwal harus aktif dan belum lewat untuk pemesanan.
- Jadwal yang sudah memiliki reservasi tidak dihapus permanen. Perubahan yang memengaruhi reservasi harus ditolak atau dijalankan sebagai proses penjadwalan ulang terkontrol dengan notifikasi dan audit.

### 4.4 Reservasi dan ketersediaan
- Pasien memilih dokter, tanggal, slot, serta mengisi keluhan awal.
- API ketersediaan hanya informasi terkini, bukan jaminan alokasi.
- Saat membuat reservasi, backend memvalidasi ulang kepemilikan pasien, jadwal aktif, waktu, kapasitas, status dokter, dan idempotensi di dalam transaksi.
- Reservasi sukses menghasilkan kode unik dan nomor antrean untuk tanggal/dokter yang sesuai.
- Kuota dan reservasi/antrean disimpan konsisten dalam satu transaksi; kegagalan harus rollback penuh.
- Jika kapasitas habis akibat permintaan bersamaan, kembalikan HTTP 409 dengan pesan: “Maaf, jadwal yang Anda pilih baru saja dipesan pasien lain. Silakan pilih jadwal lainnya.”
- Pasien hanya melihat dan membatalkan reservasi miliknya. Pembatalan mengikuti batas waktu kebijakan klinik dan dicatat.
- Permintaan duplikat dengan idempotency key tidak membuat reservasi/antrean ganda.

### 4.5 Antrean
- Antrean dapat difilter berdasarkan tanggal, dokter, dan status.
- Nomor antrean unik dalam lingkup yang ditetapkan (tanggal + dokter/layanan).
- Status: `waiting`, `called`, `in_progress`, `completed`, `cancelled`, `skipped`.
- Perubahan status mengikuti transisi yang diizinkan, dilakukan oleh resepsionis, dan dicatat.

### 4.6 Rekam medis dan audit
- Rekam medis terkait satu reservasi memuat keluhan, anamnesis, diagnosis, tindakan, catatan, pasien, dokter, dan waktu pemeriksaan.
- Rekam medis hanya dapat dibaca oleh pasien pemilik untuk catatan yang diizinkan serta petugas berwenang.
- Perubahan medis penting menghasilkan audit yang mencatat aktor, waktu, entitas, dan perubahan tanpa membocorkan isi medis ke log aplikasi umum.

### 4.7 Antarmuka
- Halaman pasien: beranda, autentikasi, dashboard, profil, dokter, jadwal, formulir reservasi, bukti, dan riwayat.
- Halaman resepsionis: dashboard, pasien, dokter, jadwal, reservasi, antrean, rekam medis, dan laporan ringkas.
- UI responsif, status tersedia/penuh/berhasil/gagal/dibatalkan jelas, formulir memiliki validasi, dan setiap kontrol interaktif terhubung ke alur nyata.

## 5. Kebutuhan nonfungsional
- Integritas: MySQL InnoDB, foreign key, unique constraint, transaksi, locking baris terkait, dan indeks yang relevan.
- Keamanan: hash password Laravel, autentikasi API yang sesuai (pilihan final sebelum implementasi), authorization policy, CSRF untuk sesi web, validasi input, rate limiting, dan prinsip least privilege.
- Privasi: minimisasi data respons, tidak mencatat rahasia/isi medis sensitif ke log umum, serta pembatasan akses dan retensi yang dapat dikonfigurasi.
- Keandalan: operasi penting atomik; error database tidak menghasilkan data setengah tersimpan.
- Kompatibilitas: PHP/Laravel/MySQL versi yang didukung project, dipastikan dari environment saat implementasi.
- Aksesibilitas: label input, fokus keyboard, kontras memadai, dan pesan status yang dapat dipahami.

## 6. Aturan bisnis utama
1. NIK dan SIP unik; email akun unik.
2. Kapasitas harus bilangan positif dan penggunaan kapasitas tidak pernah negatif atau melebihi batas.
3. Reservasi aktif dihitung sebagai pemakaian kapasitas.
4. Satu transaksi mengunci baris jadwal/slot yang menjadi sumber kapasitas (`SELECT ... FOR UPDATE` melalui `lockForUpdate()`), menghitung ulang kuota, lalu menyimpan reservasi, antrean, dan log.
5. Unique constraint menjadi pertahanan tambahan untuk identitas, kode reservasi, nomor antrean dalam lingkupnya, dan deduplikasi pasien-slot aktif bila desain skema memungkinkan. Constraint tidak menggantikan lock/transaksi.
6. Gunakan urutan lock konsisten dan transaksi singkat; jangan mengunci seluruh tabel atau melakukan panggilan jaringan saat lock dipegang.
7. Hanya jadwal aktif dokter aktif dan belum lewat yang menerima reservasi.
8. Perubahan/cancel/status mengikuti transisi sah dan mencatat actor serta timestamp.

## 7. Use case inti
- Pasien mendaftar, login, melengkapi profil, melihat ketersediaan, membuat reservasi, menerima bukti, melihat riwayat, dan membatalkan sesuai kebijakan.
- Resepsionis mencari/mendaftarkan pasien, mengelola dokter dan jadwal, memverifikasi reservasi, memanggil antrean, menyelesaikan layanan, serta mengelola rekam medis sesuai kewenangan.
- Sistem menangani dua reservasi bersamaan dengan tepat satu sukses ketika satu kapasitas tersisa dan menolak lainnya tanpa data parsial.

## 8. Edge case wajib
- Dua pasien berlomba atas slot terakhir; permintaan replay/duplikat; pembatalan bersamaan dengan pemesanan.
- Jadwal berubah/nonaktif ketika reservasi sedang dibuat atau sudah terkonfirmasi.
- Dokter dinonaktifkan sementara memiliki jadwal/reservasi.
- Jadwal lampau, waktu zona berbeda, kapasitas nol/negatif, dan jadwal bertumpuk.
- Database gagal sebelum commit; rollback semua entitas terkait.
- Pasien mengakses reservasi/rekam medis orang lain.
- Dua petugas mengubah reservasi yang sama; gunakan optimistic versioning atau lock dan tolak konflik stale.
- Nomor antrean atau kode reservasi bentrok; retry terbatas hanya untuk constraint yang diketahui.

## 9. Kriteria penerimaan
- Migration membuat seluruh tabel dan constraint relasional di MySQL/InnoDB.
- Role dan kepemilikan ditegakkan pada seluruh endpoint, bukan hanya UI.
- Reservasi paralel pada satu kapasitas menghasilkan tepat satu reservasi dan antrean aktif; request lain menerima 409.
- Kegagalan transaksi tidak meninggalkan reservasi/log/antrean parsial.
- API availability menghitung kapasitas dari reservasi aktif, sedangkan pembuatan reservasi selalu menghitung ulang di bawah lock.
- Jadwal bertumpuk, waktu lampau, dokter nonaktif, dan perubahan jadwal destruktif ditolak.
- Test mencakup otorisasi, idempotensi, pembatalan, rollback, antrean, dan konkurensi menggunakan MySQL yang mendukung InnoDB locking.
- Endpoint dan proses instalasi terdokumentasi; bukti pengujian hanya dilaporkan setelah dijalankan.

## 10. Keputusan yang perlu disetujui sebelum implementasi
- Versi Laravel/PHP berdasarkan repo dan environment.
- Apakah reservasi dibuat langsung `confirmed` atau memulai sebagai `pending`, dan status mana yang mengonsumsi kapasitas.
- Batas waktu pembatalan dan apakah resepsionis dapat melakukan override.
- Lingkup nomor antrean (dokter atau layanan) serta reset harian.
- Pilihan autentikasi API (misalnya Sanctum) dan alur akun resepsionis.
- Apakah slot berupa baris jadwal per slot atau kapasitas pada blok jadwal. Rekomendasi arsitektur: baris slot eksplisit agar lock dan unique constraint mudah diuji.
