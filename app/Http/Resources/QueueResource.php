<?php

namespace App\Http\Resources;

use App\Models\Queue;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Queue */
class QueueResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'queue_date' => $this->queue_date?->toDateString(),
            'status' => $this->status,
            'doctor' => new DoctorResource($this->whenLoaded('doctor')),
            'reservation' => $this->whenLoaded('reservation', fn (): array => [
                'id' => $this->reservation->id,
                'code' => $this->reservation->code,
                'status' => $this->reservation->status,
                'patient' => $this->reservation->relationLoaded('patient') && $this->reservation->patient !== null
                    ? (new PatientSummaryResource($this->reservation->patient))->resolve()
                    : null,
            ]),
        ];
    }
}
