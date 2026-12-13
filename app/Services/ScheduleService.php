<?php

namespace App\Services;

use App\Exceptions\ScheduleConflictException;
use App\Models\Doctor;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\ScheduleSlot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ScheduleService
{
    /** @param array<string, mixed> $data */
    public function create(array $data): Schedule
    {
        return DB::transaction(function () use ($data): Schedule {
            $doctor = Doctor::query()->whereKey($data['doctor_id'])->lockForUpdate()->firstOrFail();

            $startsAt = CarbonImmutable::parse($data['starts_at']);
            $endsAt = CarbonImmutable::parse($data['ends_at']);

            $this->assertValidRange($startsAt, $endsAt);
            $this->assertNoOverlap($doctor->id, $startsAt, $endsAt);

            $schedule = Schedule::create([
                'doctor_id' => $doctor->id,
                'service_id' => $data['service_id'] ?? null,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'slot_duration_minutes' => $data['slot_duration_minutes'],
                'is_active' => $data['is_active'] ?? true,
            ]);

            $this->generateSlots($schedule, (int) $data['capacity']);

            return $schedule->load(['doctor', 'service', 'slots']);
        }, 3);
    }

    /** @param array<string, mixed> $data */
    public function update(Schedule $schedule, array $data): Schedule
    {
        return DB::transaction(function () use ($schedule, $data): Schedule {
            $locked = Schedule::query()->whereKey($schedule->id)->lockForUpdate()->firstOrFail();
            Doctor::query()->whereKey($locked->doctor_id)->lockForUpdate()->firstOrFail();

            $affectsReservations = $this->affectsReservations($locked, $data);

            if ($affectsReservations && $this->hasAnyReservation($locked)) {
                throw new ScheduleConflictException(
                    'Jadwal ini sudah memiliki reservasi sehingga perubahan waktu, dokter, layanan, atau kapasitas ditolak. Nonaktifkan jadwal atau buat jadwal baru.',
                );
            }

            $doctorId = $data['doctor_id'] ?? $locked->doctor_id;
            $startsAt = isset($data['starts_at']) ? CarbonImmutable::parse($data['starts_at']) : $locked->starts_at;
            $endsAt = isset($data['ends_at']) ? CarbonImmutable::parse($data['ends_at']) : $locked->ends_at;

            $this->assertValidRange($startsAt, $endsAt);

            if ($affectsReservations || ($data['is_active'] ?? $locked->is_active)) {
                $this->assertNoOverlap($doctorId, $startsAt, $endsAt, $locked->id);
            }

            if ($locked->doctor_id !== $doctorId) {
                Doctor::query()->whereKey($doctorId)->lockForUpdate()->firstOrFail();
            }

            $previousCapacity = (int) ($locked->slots()->value('capacity') ?? 1);

            $locked->fill([
                'doctor_id' => $doctorId,
                'service_id' => array_key_exists('service_id', $data) ? $data['service_id'] : $locked->service_id,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'slot_duration_minutes' => $data['slot_duration_minutes'] ?? $locked->slot_duration_minutes,
                'is_active' => $data['is_active'] ?? $locked->is_active,
            ])->save();

            if ($affectsReservations) {
                $locked->slots()->delete();
                $this->generateSlots($locked, (int) ($data['capacity'] ?? $previousCapacity));
            }

            return $locked->refresh()->load(['doctor', 'service', 'slots']);
        }, 3);
    }

    /**
     * Snapshot ketersediaan; bukan jaminan alokasi.
     *
     * @return array<int, array<string, mixed>>
     */
    public function availableSlots(int $doctorId, string $date): array
    {
        $activeStatuses = config('clinic.active_reservation_statuses');
        $now = now();

        return ScheduleSlot::query()
            ->with(['schedule.doctor', 'schedule.service'])
            ->withCount(['reservations as active_reservations_count' => fn ($query) => $query->whereIn('status', $activeStatuses)])
            ->whereDate('starts_at', $date)
            ->where('is_active', true)
            ->where('starts_at', '>', $now)
            ->whereHas('schedule', fn ($query) => $query->where('is_active', true)->where('doctor_id', $doctorId))
            ->whereHas('schedule.doctor', fn ($query) => $query->where('is_active', true))
            ->orderBy('starts_at')
            ->get()
            ->map(function (ScheduleSlot $slot): array {
                $used = (int) $slot->active_reservations_count;
                $remaining = max(0, $slot->capacity - $used);

                return [
                    'id' => $slot->id,
                    'schedule_id' => $slot->schedule_id,
                    'starts_at' => $slot->starts_at->toIso8601String(),
                    'ends_at' => $slot->ends_at->toIso8601String(),
                    'capacity' => $slot->capacity,
                    'used' => $used,
                    'remaining' => $remaining,
                    'is_full' => $remaining === 0,
                    'service' => $slot->schedule?->service === null ? null : [
                        'id' => $slot->schedule->service->id,
                        'name' => $slot->schedule->service->name,
                    ],
                ];
            })
            ->all();
    }

    /** @param array<string, mixed> $data */
    private function affectsReservations(Schedule $schedule, array $data): bool
    {
        $checks = [
            'doctor_id' => fn ($value) => (int) $value !== $schedule->doctor_id,
            'service_id' => fn ($value) => (int) $value !== (int) $schedule->service_id,
            'starts_at' => fn ($value) => CarbonImmutable::parse($value)->ne($schedule->starts_at),
            'ends_at' => fn ($value) => CarbonImmutable::parse($value)->ne($schedule->ends_at),
            'slot_duration_minutes' => fn ($value) => (int) $value !== $schedule->slot_duration_minutes,
            'capacity' => fn () => true,
        ];

        foreach ($checks as $field => $changed) {
            if (array_key_exists($field, $data) && $changed($data[$field])) {
                return true;
            }
        }

        return false;
    }

    private function hasAnyReservation(Schedule $schedule): bool
    {
        return Reservation::query()
            ->whereIn('schedule_slot_id', $schedule->slots()->select('id'))
            ->exists();
    }

    private function assertValidRange(CarbonImmutable $startsAt, CarbonImmutable $endsAt): void
    {
        if (! $startsAt->lt($endsAt)) {
            throw ValidationException::withMessages([
                'ends_at' => ['Waktu selesai harus setelah waktu mulai.'],
            ]);
        }
    }

    private function assertNoOverlap(
        int $doctorId,
        CarbonImmutable $startsAt,
        CarbonImmutable $endsAt,
        ?int $ignoreScheduleId = null,
    ): void {
        $overlaps = Schedule::query()
            ->where('doctor_id', $doctorId)
            ->where('is_active', true)
            ->when($ignoreScheduleId !== null, fn ($query) => $query->whereKeyNot($ignoreScheduleId))
            ->where('starts_at', '<', $endsAt)
            ->where('ends_at', '>', $startsAt)
            ->exists();

        if ($overlaps) {
            throw new ScheduleConflictException('Jadwal dokter tersebut tumpang tindih dengan jadwal aktif lain.');
        }
    }

    private function generateSlots(Schedule $schedule, int $capacity): void
    {
        $cursor = $schedule->starts_at->toImmutable();
        $end = $schedule->ends_at->toImmutable();
        $rows = [];

        while ($cursor->lt($end)) {
            $slotEnd = $cursor->addMinutes($schedule->slot_duration_minutes);

            if ($slotEnd->gt($end)) {
                $slotEnd = $end;
            }

            $rows[] = [
                'schedule_id' => $schedule->id,
                'starts_at' => $cursor->toDateTimeString(),
                'ends_at' => $slotEnd->toDateTimeString(),
                'capacity' => $capacity,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ];

            $cursor = $slotEnd;
        }

        if ($rows === []) {
            throw new ScheduleConflictException('Rentang jadwal terlalu pendek untuk membuat slot.');
        }

        ScheduleSlot::query()->insert($rows);
    }
}
