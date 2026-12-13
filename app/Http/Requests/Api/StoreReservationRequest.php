<?php

namespace App\Http\Requests\Api;

use App\Models\Reservation;
use Illuminate\Foundation\Http\FormRequest;

class StoreReservationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Reservation::class) ?? false;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'schedule_slot_id' => ['required', 'integer', 'exists:schedule_slots,id'],
            'patient_id' => ['nullable', 'integer', 'exists:patients,id'],
            'complaint' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'uuid'],
        ];
    }
}
