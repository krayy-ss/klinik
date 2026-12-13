<?php

namespace Database\Seeders;

use App\Exceptions\ScheduleConflictException;
use App\Models\Doctor;
use App\Models\Schedule;
use App\Models\Service;
use App\Services\ScheduleService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

class ClinicReferenceSeeder extends Seeder
{
    /**
     * Data referensi sintetis untuk demo. Tidak membuat akun atau kredensial.
     */
    public function run(): void
    {
        $services = [
            ['name' => 'Konsultasi Umum', 'code' => 'SVC-UMUM', 'description' => 'Pemeriksaan dan konsultasi dokter umum.'],
            ['name' => 'Pemeriksaan Kesehatan', 'code' => 'SVC-CHECK', 'description' => 'Pemeriksaan kesehatan dasar.'],
            ['name' => 'Konsultasi Lanjutan', 'code' => 'SVC-LANJUT', 'description' => 'Kontrol dan konsultasi lanjutan.'],
        ];

        foreach ($services as $service) {
            Service::query()->updateOrCreate(['code' => $service['code']], $service + ['is_active' => true]);
        }

        $doctors = [
            ['name' => 'dr. Andini Prameswari', 'sip' => 'DEMO-SIP-001', 'specialty' => 'Dokter Umum', 'phone' => '+6281100000001'],
            ['name' => 'dr. Bagas Nurhadi', 'sip' => 'DEMO-SIP-002', 'specialty' => 'Dokter Umum', 'phone' => '+6281100000002'],
            ['name' => 'dr. Citra Halim', 'sip' => 'DEMO-SIP-003', 'specialty' => 'Dokter Umum', 'phone' => '+6281100000003'],
        ];

        foreach ($doctors as $doctor) {
            Doctor::query()->updateOrCreate(['sip' => $doctor['sip']], $doctor + ['is_active' => true]);
        }

        $service = Service::query()->where('code', 'SVC-UMUM')->first();
        $scheduleService = app(ScheduleService::class);

        foreach (Doctor::query()->where('is_active', true)->orderBy('id')->get() as $index => $doctor) {
            for ($offset = 1; $offset <= 3; $offset++) {
                $start = CarbonImmutable::today()->addDays($offset)->setTime(9 + $index, 0);

                if (Schedule::query()->where('doctor_id', $doctor->id)->where('starts_at', $start)->exists()) {
                    continue;
                }

                try {
                    $scheduleService->create([
                        'doctor_id' => $doctor->id,
                        'service_id' => $service?->id,
                        'starts_at' => $start->toDateTimeString(),
                        'ends_at' => $start->addHours(2)->toDateTimeString(),
                        'slot_duration_minutes' => 30,
                        'capacity' => 3,
                        'is_active' => true,
                    ]);
                } catch (ScheduleConflictException) {
                    // Jadwal demo yang bertumpuk dilewati agar seeder tetap idempoten.
                }
            }
        }
    }
}
