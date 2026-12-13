<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Smart Clinic System — Reservasi Klinik</title>
    <meta name="theme-color" content="#0b6fa4">
    <link rel="preconnect" href="https://cdn.jsdelivr.net">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
    <link href="{{ asset('css/app.css') }}" rel="stylesheet">
</head>
<body>
<div class="landing">
    <i class="bi bi-heart-pulse medical-decor medical-decor-1"></i>
    <i class="bi bi-capsule medical-decor medical-decor-2"></i>
    <i class="bi bi-bandaid medical-decor medical-decor-3"></i>
    <i class="bi bi-activity medical-decor medical-decor-4"></i>
    <i class="bi bi-file-medical medical-decor medical-decor-5"></i>
    <i class="bi bi-clipboard2-pulse medical-decor medical-decor-6"></i>
    <div class="container">
        <nav class="landing-nav">
            <a href="/" class="brand-inline">
                <span class="brand-mark"><i class="bi bi-heart-pulse"></i></span>
                <span>Smart Clinic</span>
            </a>
            <div class="d-flex gap-2">
                <a href="/app#/login" class="btn btn-soft">Masuk</a>
                <a href="/app#/register" class="btn btn-brand">Daftar Pasien</a>
            </div>
        </nav>

        <section class="hero row align-items-center g-5">
            <div class="col-lg-6">
                <span class="badge rounded-pill text-bg-light border mb-3 px-3 py-2">
                    <i class="bi bi-shield-check text-success me-1"></i> Reservasi aman tanpa double-booking
                </span>
                <h1>Antrean klinik yang rapi, reservasi yang pasti.</h1>
                <p class="lead mt-3">
                    Smart Clinic System mengelola pendaftaran pasien, jadwal dokter, reservasi, antrean,
                    dan rekam medis dasar dalam satu alur yang konsisten.
                </p>
                <div class="d-flex gap-2 mt-4 flex-wrap">
                    <a href="/app#/register" class="btn btn-brand btn-lg">Mulai Reservasi</a>
                    <a href="/app" class="btn btn-soft btn-lg">Masuk ke Aplikasi</a>
                </div>
                <div class="d-flex gap-4 mt-4 text-muted small flex-wrap">
                    <span><i class="bi bi-check2-circle text-success me-1"></i> Kuota dihitung ulang saat booking</span>
                    <span><i class="bi bi-check2-circle text-success me-1"></i> Kode & nomor antrean otomatis</span>
                </div>
            </div>
            <div class="col-lg-6">
                <div class="hero-card">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <div>
                            <div class="small text-muted">Jadwal tersedia</div>
                            <div class="fw-bold">dr. Andini — Umum</div>
                        </div>
                        <span class="badge badge-status success">Aktif</span>
                    </div>
                    <div class="hero-slot is-selected">
                        <div>
                            <div class="fw-semibold">09:00 — 09:30</div>
                            <small class="text-muted">Sisa 2 dari 3 kuota</small>
                        </div>
                        <i class="bi bi-check-circle-fill text-success"></i>
                    </div>
                    <div class="hero-slot">
                        <div>
                            <div class="fw-semibold">09:30 — 10:00</div>
                            <small class="text-muted">Sisa 1 dari 2 kuota</small>
                        </div>
                        <i class="bi bi-circle text-muted"></i>
                    </div>
                    <div class="hero-slot" style="opacity:.6">
                        <div>
                            <div class="fw-semibold">10:00 — 10:30</div>
                            <small class="text-muted">Penuh</small>
                        </div>
                        <i class="bi bi-slash-circle text-danger"></i>
                    </div>
                    <div class="alert alert-light border small mb-0 mt-3">
                        <i class="bi bi-info-circle me-1"></i>
                        Ketersediaan yang ditampilkan adalah informasi terkini. Kuota final selalu
                        dihitung ulang di server saat reservasi dibuat.
                    </div>
                </div>
            </div>
        </section>

        <section class="pb-5">
            <div class="row g-3">
                <div class="col-md-4">
                    <div class="feature-card">
                        <div class="feature-icon"><i class="bi bi-calendar2-check"></i></div>
                        <h5 class="fw-bold">Reservasi terkontrol</h5>
                        <p class="text-muted mb-0 small">Transaksi database mengunci kuota slot sehingga dua pasien tidak bisa memesan kursi terakhir bersamaan.</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="feature-card">
                        <div class="feature-icon"><i class="bi bi-people"></i></div>
                        <h5 class="fw-bold">Alur pasien & resepsionis</h5>
                        <p class="text-muted mb-0 small">Pasien memesan sendiri, resepsionis memverifikasi, memanggil antrean, dan mencatat rekam medis.</p>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="feature-card">
                        <div class="feature-icon"><i class="bi bi-journal-medical"></i></div>
                        <h5 class="fw-bold">Rekam medis terbatas</h5>
                        <p class="text-muted mb-0 small">Akses rekam medis dibatasi pemilik dan petugas berwenang, setiap perubahan penting diaudit.</p>
                    </div>
                </div>
            </div>
        </section>

        <footer class="text-center text-muted small pb-4">
            Smart Clinic System — UAS Vibe Coding. Zona waktu operasional Asia/Jakarta.
        </footer>
    </div>
</div>
</body>
</html>
