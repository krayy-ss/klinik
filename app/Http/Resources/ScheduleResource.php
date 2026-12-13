<?php

namespace App\Http\Resources;

use App\Models\Schedule;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Schedule */
class ScheduleResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'doctor' => new DoctorResource($this->whenLoaded('doctor')),
            'service' => $this->whenLoaded('service', fn () => $this->service === null ? null : new ServiceResource($this->service)),
            'starts_at' => $this->starts_at?->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'slot_duration_minutes' => $this->slot_duration_minutes,
            'is_active' => $this->is_active,
            'slots' => ScheduleSlotResource::collection($this->whenLoaded('slots')),
        ];
    }
}
