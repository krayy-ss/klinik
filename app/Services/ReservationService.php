<?php

namespace App\Services;

use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\SlotUnavailableException;
use App\Models\Patient;
use App\Models\Queue;
use App\Models\QueueCounter;
use App\Models\Reservation;
use App\Models\ReservationLog;
use App\Models\ScheduleSlot;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ReservationService
{
    /**
     * Membuat reservasi secara atomik: lock slot, hitung ulang kuota,
     * buat nomor antrean, reservasi, dan audit dalam satu transaksi.
     *
     * @param  array<string, mixed>  $data
     */
    public function create(User $actor, array $data): Reservation
    {
        $patient = $this->resolvePatient($actor, $data);

        return DB::transaction(function () use ($actor, $patient, $data): Reservation {
            /** @var ScheduleSlot $slot */
            $slot = ScheduleSlot::query()
                ->whereKey($data['schedule_slot_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $slot->loadMissing('schedule.doctor');

            $idempotencyKey = $data['idempotency_key'] ?? null;

            if ($idempotencyKey !== null) {
                $existing = Reservation::query()
                    ->where('patient_id', $patient->id)
                    ->where('idempotency_key', $idempotencyKey)
                    ->with($this->relations())
                    ->first();

                if ($existing !== null) {
                    return $existing;
                }
            }

            $this->assertSlotBookable($slot);

            $activeStatuses = config('clinic.active_reservation_statuses');

            $alreadyBooked = Reservation::query()
                ->where('patient_id', $patient->id)
                ->where('schedule_slot_id', $slot->id)
                ->whereIn('status', $activeStatuses)
                ->exists();

            if ($alreadyBooked) {
                throw new SlotUnavailableException(
                    'Anda sudah memiliki reservasi aktif pada jadwal ini.',
                    'DUPLICATE_RESERVATION',
                );
            }

            $activeCount = Reservation::query()
                ->where('schedule_slot_id', $slot->id)
                ->whereIn('status', $activeStatuses)
                ->count();

            if ($activeCount >= $slot->capacity) {
                throw new SlotUnavailableException;
            }

            $doctorId = $slot->schedule->doctor_id;
            $queueDate = $slot->starts_at->toDateString();
            $queueNumber = $this->nextQueueNumber($doctorId, $queueDate);

            $reservation = Reservation::query()->create([
                'patient_id' => $patient->id,
                'schedule_slot_id' => $slot->id,
                'code' => $this->uniqueCode($slot),
                'status' => 'pending',
                'complaint' => $data['complaint'] ?? null,
                'idempotency_key' => $idempotencyKey,
            ]);

            $reservation->queue()->create([
                'doctor_id' => $doctorId,
                'queue_date' => $queueDate,
                'number' => $queueNumber,
                'status' => 'waiting',
            ]);

            $this->log($reservation, $actor, 'created', [
                'status' => 'pending',
                'schedule_slot_id' => $slot->id,
                'queue_number' => $queueNumber,
            ]);

            return $reservation->load($this->relations());
        }, 3);
    }

    public function confirm(User $actor, Reservation $reservation): Reservation
    {
        return DB::transaction(function () use ($actor, $reservation): Reservation {
            /** @var Reservation $locked */
            $locked = Reservation::query()->whereKey($reservation->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== 'pending') {
                throw new InvalidStatusTransitionException($locked->status, 'confirmed');
            }

            $locked->update(['status' => 'confirmed']);

            $this->log($locked, $actor, 'confirmed', [
                'from' => 'pending',
                'to' => 'confirmed',
            ]);

            return $locked->refresh()->load($this->relations());
        }, 3);
    }

    public function cancel(User $actor, Reservation $reservation, ?string $reason = null): Reservation
    {
        return DB::transaction(function () use ($actor, $reservation, $reason): Reservation {
            /** @var ScheduleSlot $slot */
            $slot = ScheduleSlot::query()
                ->whereKey($reservation->schedule_slot_id)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var Reservation $locked */
            $locked = Reservation::query()->whereKey($reservation->id)->lockForUpdate()->firstOrFail();

            if (! in_array($locked->status, config('clinic.active_reservation_statuses'), true)) {
                throw new InvalidStatusTransitionException($locked->status, 'cancelled');
            }

            if ($actor->isPatient()) {
                $deadline = (int) config('clinic.cancellation_deadline_minutes');

                if (now()->addMinutes($deadline)->greaterThan($slot->starts_at)) {
                    throw new SlotUnavailableException(
                        "Pembatalan tidak dapat dilakukan kurang dari {$deadline} menit sebelum jadwal. Silakan hubungi resepsionis.",
                        'CANCELLATION_WINDOW_CLOSED',
                    );
                }
            }

            $previousStatus = $locked->status;
            $locked->update(['status' => 'cancelled']);

            $locked->queue()->update(['status' => 'cancelled']);

            $this->log($locked, $actor, 'cancelled', array_filter([
                'from' => $previousStatus,
                'to' => 'cancelled',
                'reason' => $reason,
            ], static fn (mixed $value): bool => $value !== null));

            return $locked->refresh()->load($this->relations());
        }, 3);
    }

    /** @param array<string, mixed> $data */
    private function resolvePatient(User $actor, array $data): Patient
    {
        if ($actor->isPatient()) {
            $patient = $actor->patient;

            if ($patient === null) {
                throw ValidationException::withMessages([
                    'patient' => ['Profil pasien belum lengkap. Lengkapi profil sebelum membuat reservasi.'],
                ]);
            }

            return $patient;
        }

        if ($actor->isReceptionist()) {
            if (empty($data['patient_id'])) {
                throw ValidationException::withMessages([
                    'patient_id' => ['Pasien wajib dipilih saat resepsionis membuat reservasi.'],
                ]);
            }

            return Patient::query()->findOrFail($data['patient_id']);
        }

        abort(403, 'Anda tidak berhak membuat reservasi.');
    }

    private function assertSlotBookable(ScheduleSlot $slot): void
    {
        $schedule = $slot->schedule;
        $doctor = $schedule?->doctor;

        if ($schedule === null || $doctor === null) {
            throw new SlotUnavailableException('Jadwal yang dipilih tidak ditemukan.', 'SLOT_UNAVAILABLE');
        }

        if (! $slot->is_active || ! $schedule->is_active || ! $doctor->is_active) {
            throw new SlotUnavailableException('Jadwal yang dipilih sudah tidak aktif.', 'SLOT_UNAVAILABLE');
        }

        if ($slot->starts_at->lessThanOrEqualTo(now())) {
            throw new SlotUnavailableException('Jadwal yang dipilih sudah lewat.', 'SLOT_UNAVAILABLE');
        }
    }

    private function nextQueueNumber(int $doctorId, string $queueDate): int
    {
        DB::table('queue_counters')->insertOrIgnore([
            'doctor_id' => $doctorId,
            'queue_date' => $queueDate,
            'last_number' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        /** @var QueueCounter $counter */
        $counter = QueueCounter::query()
            ->where('doctor_id', $doctorId)
            ->whereDate('queue_date', $queueDate)
            ->lockForUpdate()
            ->firstOrFail();

        $highestExisting = (int) Queue::query()
            ->where('doctor_id', $doctorId)
            ->whereDate('queue_date', $queueDate)
            ->max('number');

        if ($counter->last_number < $highestExisting) {
            $counter->last_number = $highestExisting;
        }

        $number = $counter->last_number + 1;
        $counter->update(['last_number' => $number]);

        return $number;
    }

    private function uniqueCode(ScheduleSlot $slot): string
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $code = sprintf(
                'SC-%s-%s',
                $slot->starts_at->format('Ymd'),
                Str::upper(Str::random(6)),
            );

            if (! Reservation::query()->where('code', $code)->exists()) {
                return $code;
            }
        }

        throw new SlotUnavailableException('Gagal membuat kode reservasi unik. Silakan coba lagi.', 'CODE_GENERATION_FAILED');
    }

    /** @param array<string, mixed> $changes */
    private function log(Reservation $reservation, User $actor, string $action, array $changes): void
    {
        ReservationLog::query()->create([
            'reservation_id' => $reservation->id,
            'actor_user_id' => $actor->id,
            'action' => $action,
            'changes' => $changes,
        ]);
    }

    /** @return array<int, string> */
    private function relations(): array
    {
        return ['patient', 'scheduleSlot.schedule.doctor', 'scheduleSlot.schedule.service', 'queue'];
    }
}
