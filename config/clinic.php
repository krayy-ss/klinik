<?php

return [
    /*
    | Zona waktu operasional klinik. Waktu disimpan menggunakan zona ini dan
    | dikonversi eksplisit pada lapisan tampilan/API bila diperlukan.
    */
    'timezone' => env('CLINIC_TIMEZONE', 'Asia/Jakarta'),

    /*
    | Batas waktu (menit) sebelum slot dimulai di mana pasien tidak lagi
    | boleh membatalkan reservasi sendiri. Resepsionis dapat melakukan
    | override administratif.
    */
    'cancellation_deadline_minutes' => (int) env('CLINIC_CANCELLATION_DEADLINE', 120),

    /*
    | Status reservasi yang dianggap aktif dan masih mengonsumsi kuota.
    */
    'active_reservation_statuses' => ['pending', 'confirmed', 'checked_in', 'in_progress'],

    /*
    | Status terminal yang membebaskan kuota.
    */
    'terminal_reservation_statuses' => ['cancelled', 'completed', 'no_show'],
];
