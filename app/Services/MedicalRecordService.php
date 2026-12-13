<?php

namespace App\Services;

use App\Models\MedicalRecord;
use App\Models\Reservation;
use App\Models\ReservationLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MedicalRecordService
{
    /** @param array<string, mixed> $data */
    public function create(User $actor, array $data): MedicalRecord
    {
        return DB::transaction(function () use ($actor, $data): MedicalRecord {
            /** @var Reservation $reservation */
            $reservation = Reservation::query()
                ->whereKey($data['reservation_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($reservation->status, ['checked_in', 'in_progress', 'completed'], true)) {
                throw ValidationException::withMessages([
                    'reservation_id' => ['Rekam medis hanya dapat dicatat untuk reservasi yang sedang dilayani atau selesai.'],
                ]);
            }

            $exists = MedicalRecord::query()->where('reservation_id', $reservation->id)->exists();

            if ($exists) {
                throw ValidationException::withMessages([
                    'reservation_id' => ['Reservasi ini sudah memiliki rekam medis.'],
                ]);
            }

            $record = MedicalRecord::query()->create([
                'reservation_id' => $reservation->id,
                'patient_id' => $reservation->patient_id,
                'doctor_id' => $reservation->scheduleSlot->schedule->doctor_id,
                'author_user_id' => $actor->id,
                'anamnesis' => $data['anamnesis'] ?? null,
                'diagnosis' => $data['diagnosis'] ?? null,
                'treatment' => $data['treatment'] ?? null,
                'notes' => $data['notes'] ?? null,
            ]);

            $this->log($record, $actor, 'medical_record_created', ['medical_record_id' => $record->id]);

            return $record->load(['patient', 'doctor', 'author']);
        }, 3);
    }

    /** @param array<string, mixed> $data */
    public function update(MedicalRecord $record, array $data, User $actor): MedicalRecord
    {
        return DB::transaction(function () use ($record, $data, $actor): MedicalRecord {
            /** @var MedicalRecord $locked */
            $locked = MedicalRecord::query()->whereKey($record->id)->lockForUpdate()->firstOrFail();

            $locked->fill($data)->save();

            $this->log($locked, $actor, 'medical_record_updated', [
                'medical_record_id' => $locked->id,
                'fields' => array_keys($data),
            ]);

            return $locked->refresh()->load(['patient', 'doctor', 'author']);
        }, 3);
    }

    /** @param array<string, mixed> $changes */
    private function log(MedicalRecord $record, User $actor, string $action, array $changes): void
    {
        ReservationLog::query()->create([
            'reservation_id' => $record->reservation_id,
            'actor_user_id' => $actor->id,
            'action' => $action,
            'changes' => $changes,
        ]);
    }
}
