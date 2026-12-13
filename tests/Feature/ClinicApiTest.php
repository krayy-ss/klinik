<?php

namespace Tests\Feature;

use App\Models\Doctor;
use App\Models\Patient;
use App\Models\Queue;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\ScheduleSlot;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ClinicApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_receptionist_account_is_provisioned_only_through_the_internal_command(): void
    {
        $this->artisan('clinic:create-receptionist', [
            'name' => 'Resepsionis Demo',
            'email' => 'resepsionis@example.test',
            '--password' => 'Strong-password!123',
        ])->assertSuccessful();

        $this->assertDatabaseHas('users', [
            'email' => 'resepsionis@example.test',
            'role' => User::ROLE_RECEPTIONIST,
        ]);
    }

    public function test_patient_cannot_manage_schedules_or_read_another_patient(): void
    {
        $patientUser = $this->patientUser();
        $otherPatient = Patient::factory()->create();
        Sanctum::actingAs($patientUser);

        $this->getJson('/api/v1/patients')->assertForbidden();
        $this->getJson("/api/v1/patients/{$otherPatient->id}")->assertForbidden();

        $doctor = $this->doctor();
        $this->postJson('/api/v1/schedules', [
            'doctor_id' => $doctor->id,
            'starts_at' => now()->addDay()->setTime(9, 0)->toDateTimeString(),
            'ends_at' => now()->addDay()->setTime(11, 0)->toDateTimeString(),
            'slot_duration_minutes' => 30,
            'capacity' => 2,
        ])->assertForbidden();
    }

    public function test_receptionist_creates_schedule_with_generated_slots_and_overlap_is_rejected(): void
    {
        Sanctum::actingAs(User::factory()->receptionist()->create());
        $doctor = $this->doctor();
        $startsAt = now()->addDays(2)->setTime(9, 0);

        $response = $this->postJson('/api/v1/schedules', [
            'doctor_id' => $doctor->id,
            'starts_at' => $startsAt->toDateTimeString(),
            'ends_at' => $startsAt->copy()->addHours(2)->toDateTimeString(),
            'slot_duration_minutes' => 30,
            'capacity' => 3,
        ])->assertCreated()
            ->assertJsonPath('data.slot_duration_minutes', 30)
            ->assertJsonCount(4, 'data.slots');

        $scheduleId = $response->json('data.id');
        $this->assertSame(4, ScheduleSlot::query()->where('schedule_id', $scheduleId)->count());

        $this->postJson('/api/v1/schedules', [
            'doctor_id' => $doctor->id,
            'starts_at' => $startsAt->copy()->addMinutes(30)->toDateTimeString(),
            'ends_at' => $startsAt->copy()->addHour()->toDateTimeString(),
            'slot_duration_minutes' => 30,
            'capacity' => 1,
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');

        $this->postJson('/api/v1/schedules', [
            'doctor_id' => $doctor->id,
            'starts_at' => now()->subDay()->toDateTimeString(),
            'ends_at' => now()->subDay()->addHour()->toDateTimeString(),
            'slot_duration_minutes' => 30,
            'capacity' => 1,
        ])->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }

    public function test_availability_counts_only_active_reservations(): void
    {
        $slot = $this->bookableSlot(capacity: 2);
        $patient = Patient::factory()->create();
        Sanctum::actingAs(User::factory()->patient()->create());

        Reservation::query()->create([
            'patient_id' => $patient->id,
            'schedule_slot_id' => $slot->id,
            'code' => 'SC-TEST-000001',
            'status' => 'pending',
        ]);

        $this->getJson('/api/v1/available-slots?doctor_id='.$slot->schedule->doctor_id.'&date='.$slot->starts_at->toDateString())
            ->assertOk()
            ->assertJsonPath('data.0.remaining', 1)
            ->assertJsonPath('data.0.is_full', false);
    }

    public function test_reservation_success_creates_code_queue_and_audit(): void
    {
        $patientUser = $this->patientUser();
        Sanctum::actingAs($patientUser);
        $slot = $this->bookableSlot(capacity: 1);

        $response = $this->postJson('/api/v1/reservations', [
            'schedule_slot_id' => $slot->id,
            'complaint' => 'Demam sejak kemarin',
            'idempotency_key' => 'b1d5b5f4-4b3d-4f4e-9d5a-6f7f4c1b2a10',
        ])->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.queue.number', 1)
            ->assertJsonPath('data.queue.status', 'waiting');

        $this->assertStringStartsWith('SC-', $response->json('data.code'));
        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('queues', 1);
        $this->assertDatabaseCount('reservation_logs', 1);
    }

    public function test_last_capacity_returns_409_with_the_required_message(): void
    {
        $slot = $this->bookableSlot(capacity: 1);

        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])->assertCreated();

        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SLOT_UNAVAILABLE')
            ->assertJsonPath('error.message', 'Maaf, jadwal yang Anda pilih baru saja dipesan pasien lain. Silakan pilih jadwal lainnya.');

        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('queues', 1);
    }

    public function test_idempotency_key_returns_the_same_reservation_without_duplicating_queue(): void
    {
        $patientUser = $this->patientUser();
        Sanctum::actingAs($patientUser);
        $slot = $this->bookableSlot(capacity: 2);
        $payload = [
            'schedule_slot_id' => $slot->id,
            'idempotency_key' => '8a7f4e19-3a4d-4f5b-9c5e-7a8b9c0d1e2f',
        ];

        $first = $this->postJson('/api/v1/reservations', $payload)->assertCreated();
        $second = $this->postJson('/api/v1/reservations', $payload)->assertCreated();

        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('queues', 1);
    }

    public function test_same_patient_cannot_have_two_active_reservations_on_the_same_slot(): void
    {
        $patientUser = $this->patientUser();
        Sanctum::actingAs($patientUser);
        $slot = $this->bookableSlot(capacity: 5);

        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])->assertCreated();

        $this->postJson('/api/v1/reservations', [
            'schedule_slot_id' => $slot->id,
            'idempotency_key' => 'f2b1c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'DUPLICATE_RESERVATION');
    }

    public function test_patient_cannot_cancel_another_patients_reservation(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $reservation = $this->reservationFor($this->patientUser(), $slot);

        Sanctum::actingAs($this->patientUser());

        $this->patchJson("/api/v1/reservations/{$reservation->id}/cancel")
            ->assertForbidden();
    }

    public function test_cancellation_frees_capacity_and_releases_the_slot(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $owner = $this->patientUser();
        $reservation = $this->reservationFor($owner, $slot);

        Sanctum::actingAs($owner);
        $this->patchJson("/api/v1/reservations/{$reservation->id}/cancel", ['reason' => 'Berhalangan'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertDatabaseHas('queues', ['reservation_id' => $reservation->id, 'status' => 'cancelled']);

        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])->assertCreated();
    }

    public function test_receptionist_queue_transition_and_medical_record_flow(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $owner = $this->patientUser();
        $reservation = $this->reservationFor($owner, $slot);
        $queue = $reservation->queue;

        Sanctum::actingAs(User::factory()->receptionist()->create());

        $this->patchJson("/api/v1/queues/{$queue->id}/call")->assertOk()->assertJsonPath('data.status', 'called');
        $this->assertDatabaseHas('reservations', ['id' => $reservation->id, 'status' => 'checked_in']);

        $this->patchJson("/api/v1/queues/{$queue->id}/start")->assertOk()->assertJsonPath('data.status', 'in_progress');

        $record = $this->postJson('/api/v1/medical-records', [
            'reservation_id' => $reservation->id,
            'anamnesis' => 'Riwayat demam tiga hari',
            'diagnosis' => 'Observasi',
            'treatment' => 'Istirahat dan hidrasi',
            'notes' => 'Kontrol bila memburuk',
        ])->assertCreated()
            ->assertJsonPath('data.reservation_id', $reservation->id);

        $this->patchJson("/api/v1/queues/{$queue->id}/complete")->assertOk()->assertJsonPath('data.status', 'completed');
        $this->assertDatabaseHas('reservations', ['id' => $reservation->id, 'status' => 'completed']);

        $this->patchJson("/api/v1/queues/{$queue->id}/call")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'INVALID_STATUS_TRANSITION');

        Sanctum::actingAs($owner);
        $this->getJson("/api/v1/medical-records/{$record->json('data.id')}")
            ->assertOk()
            ->assertJsonPath('data.diagnosis', 'Observasi');

        Sanctum::actingAs($this->patientUser());
        $this->getJson("/api/v1/medical-records/{$record->json('data.id')}")->assertForbidden();
    }

    public function test_schedule_timing_change_with_reservation_is_rejected_but_deactivation_is_allowed(): void
    {
        $slot = $this->bookableSlot(capacity: 1, withReservation: true);
        $schedule = $slot->schedule;
        Sanctum::actingAs(User::factory()->receptionist()->create());

        $this->putJson("/api/v1/schedules/{$schedule->id}", [
            'starts_at' => $schedule->starts_at->copy()->addHour()->toDateTimeString(),
            'ends_at' => $schedule->ends_at->copy()->addHour()->toDateTimeString(),
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');

        $this->putJson("/api/v1/schedules/{$schedule->id}", ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);
    }

    public function test_inactive_doctor_and_past_slot_cannot_accept_reservations(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $slot->schedule->doctor->update(['is_active' => false]);

        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SLOT_UNAVAILABLE');

        $pastSlot = $this->bookableSlot(capacity: 1, startsAt: now()->subHours(2));
        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $pastSlot->id])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SLOT_UNAVAILABLE');
    }

    public function test_receptionist_confirms_pending_reservation_and_patient_cannot(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $owner = $this->patientUser();
        $reservation = $this->reservationFor($owner, $slot);

        Sanctum::actingAs(User::factory()->receptionist()->create());
        $this->patchJson("/api/v1/reservations/{$reservation->id}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseHas('reservation_logs', [
            'reservation_id' => $reservation->id,
            'action' => 'confirmed',
        ]);

        $this->patchJson("/api/v1/reservations/{$reservation->id}/confirm")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'INVALID_STATUS_TRANSITION');

        Sanctum::actingAs($owner);
        $pending = $this->reservationFor($this->patientUser(), $this->bookableSlot(capacity: 1));
        $this->patchJson("/api/v1/reservations/{$pending->id}/confirm")->assertForbidden();
    }

    public function test_receptionist_creates_patient_but_public_patient_cannot(): void
    {
        $payload = [
            'nik' => '3201010101010001',
            'full_name' => 'Pasien Baru',
            'gender' => 'female',
            'birth_place' => 'Bandung',
            'birth_date' => '1994-02-03',
            'phone' => '081234567890',
            'email' => 'pasien.baru@example.test',
            'address' => 'Jl. Baru No. 1',
        ];

        Sanctum::actingAs(User::factory()->receptionist()->create());
        $this->postJson('/api/v1/patients', $payload)
            ->assertCreated()
            ->assertJsonPath('data.full_name', 'Pasien Baru');

        $this->assertDatabaseHas('patients', ['nik' => '3201010101010001']);

        $this->postJson('/api/v1/patients', $payload)
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');

        Sanctum::actingAs($this->patientUser());
        $this->postJson('/api/v1/patients', array_merge($payload, ['nik' => '3201010101010002']))
            ->assertForbidden();
    }

    public function test_report_summary_counts_capacity_and_active_reservations(): void
    {
        $slot = $this->bookableSlot(capacity: 2);
        $this->reservationFor($this->patientUser(), $slot);
        $date = $slot->starts_at->toDateString();

        Sanctum::actingAs(User::factory()->receptionist()->create());
        $this->getJson("/api/v1/reports/summary?date={$date}")
            ->assertOk()
            ->assertJsonPath('data.date', $date)
            ->assertJsonPath('data.capacity.slots', 1)
            ->assertJsonPath('data.capacity.total', 2)
            ->assertJsonPath('data.capacity.booked_active', 1)
            ->assertJsonPath('data.capacity.remaining', 1)
            ->assertJsonPath('data.reservations.pending', 1);

        Sanctum::actingAs($this->patientUser());
        $this->getJson("/api/v1/reports/summary?date={$date}")->assertForbidden();
    }

    public function test_medical_record_index_is_receptionist_only_and_searchable(): void
    {
        $slot = $this->bookableSlot(capacity: 1);
        $owner = $this->patientUser();
        $reservation = $this->reservationFor($owner, $slot);
        $queue = $reservation->queue;

        Sanctum::actingAs(User::factory()->receptionist()->create());
        $this->patchJson("/api/v1/queues/{$queue->id}/call")->assertOk();
        $this->patchJson("/api/v1/queues/{$queue->id}/start")->assertOk();
        $this->postJson('/api/v1/medical-records', [
            'reservation_id' => $reservation->id,
            'diagnosis' => 'Faringitis ringan',
        ])->assertCreated();

        $this->getJson('/api/v1/medical-records?q='.urlencode($owner->patient->full_name))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.diagnosis', 'Faringitis ringan');

        $this->getJson('/api/v1/medical-records?q=TidakAdaYangCocok')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/medical-records')->assertForbidden();
    }

    public function test_failed_queue_creation_rolls_back_reservation_and_audit(): void
    {
        Sanctum::actingAs($this->patientUser());
        $slot = $this->bookableSlot(capacity: 1);

        Queue::creating(static function (): void {
            throw new \RuntimeException('Simulasi kegagalan pembuatan antrean.');
        });

        $this->postJson('/api/v1/reservations', ['schedule_slot_id' => $slot->id])
            ->assertStatus(500);

        $this->assertDatabaseCount('reservations', 0);
        $this->assertDatabaseCount('queues', 0);
        $this->assertDatabaseCount('reservation_logs', 0);
    }

    public function test_authenticated_api_requests_are_rate_limited(): void
    {
        Sanctum::actingAs($this->patientUser());

        for ($i = 0; $i < 120; $i++) {
            $this->getJson('/api/v1/me')->assertOk();
        }

        $this->getJson('/api/v1/me')
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'TOO_MANY_REQUESTS');
    }

    private function patientUser(): User
    {
        $user = User::factory()->patient()->create();
        Patient::factory()->create(['user_id' => $user->id]);

        return $user->refresh();
    }

    private function doctor(): Doctor
    {
        return Doctor::query()->create([
            'name' => 'dr. Sintetis',
            'sip' => 'SIP-'.fake()->unique()->numerify('######'),
            'specialty' => 'Umum',
            'phone' => '+628111111111',
            'is_active' => true,
        ]);
    }

    private function bookableSlot(int $capacity = 1, bool $withReservation = false, ?Carbon $startsAt = null): ScheduleSlot
    {
        $doctor = $this->doctor();
        $service = Service::query()->create([
            'name' => 'Konsultasi '.fake()->unique()->numerify('###'),
            'code' => 'SVC-'.fake()->unique()->numerify('###'),
            'is_active' => true,
        ]);

        $startsAt = ($startsAt ?? now()->addDays(2)->setTime(9, 0))->copy();
        $schedule = Schedule::query()->create([
            'doctor_id' => $doctor->id,
            'service_id' => $service->id,
            'starts_at' => $startsAt,
            'ends_at' => $startsAt->copy()->addMinutes(30),
            'slot_duration_minutes' => 30,
            'is_active' => true,
        ]);

        $slot = ScheduleSlot::query()->create([
            'schedule_id' => $schedule->id,
            'starts_at' => $startsAt,
            'ends_at' => $startsAt->copy()->addMinutes(30),
            'capacity' => $capacity,
            'is_active' => true,
        ]);

        if ($withReservation) {
            $this->reservationFor($this->patientUser(), $slot);
        }

        return $slot->load('schedule.doctor');
    }

    private function reservationFor(User $owner, ScheduleSlot $slot): Reservation
    {
        $reservation = Reservation::query()->create([
            'patient_id' => $owner->patient->id,
            'schedule_slot_id' => $slot->id,
            'code' => 'SC-'.fake()->unique()->numerify('TEST-######'),
            'status' => 'pending',
        ]);

        Queue::query()->create([
            'reservation_id' => $reservation->id,
            'doctor_id' => $slot->schedule->doctor_id,
            'queue_date' => $slot->starts_at->toDateString(),
            'number' => Queue::query()->max('number') + 1,
            'status' => 'waiting',
        ]);

        return $reservation->refresh();
    }
}
