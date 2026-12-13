<?php

namespace App\Http\Resources;

use App\Models\Reservation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Reservation */
class ReservationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'status' => $this->status,
            'complaint' => $this->complaint,
            'patient' => new PatientSummaryResource($this->whenLoaded('patient')),
            'slot' => $this->whenLoaded('scheduleSlot', fn (): array => [
                'id' => $this->scheduleSlot->id,
                'starts_at' => $this->scheduleSlot->starts_at?->toIso8601String(),
                'ends_at' => $this->scheduleSlot->ends_at?->toIso8601String(),
                'schedule' => $this->scheduleSlot->relationLoaded('schedule') && $this->scheduleSlot->schedule !== null
                    ? [
                        'id' => $this->scheduleSlot->schedule->id,
                        'doctor' => $this->scheduleSlot->schedule->relationLoaded('doctor') && $this->scheduleSlot->schedule->doctor !== null
                            ? (new DoctorResource($this->scheduleSlot->schedule->doctor))->resolve()
                            : null,
                        'service' => $this->scheduleSlot->schedule->relationLoaded('service') && $this->scheduleSlot->schedule->service !== null
                            ? (new ServiceResource($this->scheduleSlot->schedule->service))->resolve()
                            : null,
                    ]
                    : null,
            ]),
            'queue' => new QueueResource($this->whenLoaded('queue')),
            'medical_record' => new MedicalRecordResource($this->whenLoaded('medicalRecord')),
            'has_medical_record' => $this->relationLoaded('medicalRecord')
                ? $this->medicalRecord !== null
                : (bool) ($this->medical_record_exists ?? false),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
