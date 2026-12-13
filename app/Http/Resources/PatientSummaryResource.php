<?php

namespace App\Http\Resources;

use App\Models\Patient;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Patient */
class PatientSummaryResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $maskedNik = $this->nik === null
            ? null
            : str_repeat('*', max(0, strlen($this->nik) - 4)).substr($this->nik, -4);

        return [
            'id' => $this->id,
            'nik_masked' => $maskedNik,
            'full_name' => $this->full_name,
            'gender' => $this->gender,
            'birth_date' => $this->birth_date?->toDateString(),
            'phone' => $this->phone,
        ];
    }
}
