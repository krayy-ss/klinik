<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ClinicSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_clinic_tables_and_capacity_supporting_tables_are_created(): void
    {
        foreach ([
            'patients',
            'doctors',
            'services',
            'schedules',
            'schedule_slots',
            'reservations',
            'queues',
            'queue_counters',
            'medical_records',
            'reservation_logs',
        ] as $table) {
            $this->assertTrue(Schema::hasTable($table), "Expected {$table} table to exist.");
        }

        $this->assertTrue(Schema::hasColumn('users', 'role'));
        $this->assertTrue(Schema::hasColumn('schedule_slots', 'capacity'));
        $this->assertTrue(Schema::hasColumn('reservations', 'schedule_slot_id'));
        $this->assertTrue(Schema::hasColumn('queues', 'number'));
    }

    public function test_database_rejects_a_schedule_slot_with_zero_capacity(): void
    {
        if (DB::connection()->getDriverName() !== 'mysql') {
            $this->markTestSkipped('Check-constraint verification requires MySQL/MariaDB.');
        }

        $doctorId = DB::table('doctors')->insertGetId([
            'name' => 'Synthetic Doctor',
            'sip' => 'SYNTHETIC-SIP-01',
            'specialty' => 'General Practice',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $scheduleId = DB::table('schedules')->insertGetId([
            'doctor_id' => $doctorId,
            'starts_at' => '2030-01-01 09:00:00',
            'ends_at' => '2030-01-01 12:00:00',
            'slot_duration_minutes' => 30,
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->expectException(QueryException::class);

        DB::table('schedule_slots')->insert([
            'schedule_id' => $scheduleId,
            'starts_at' => '2030-01-01 09:00:00',
            'ends_at' => '2030-01-01 09:30:00',
            'capacity' => 0,
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
