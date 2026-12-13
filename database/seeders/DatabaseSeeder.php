<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Data referensi klinik saja. db:seed TIDAK boleh membuat akun atau kredensial;
        // akun resepsionis dibuat hanya lewat `php artisan clinic:create-receptionist`.
        $this->call([
            ClinicReferenceSeeder::class,
        ]);
    }
}
