<?php

namespace App\Http\Requests\Api;

use App\Models\Patient;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePatientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Patient::class) ?? false;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'nik' => ['required', 'string', 'digits:16', Rule::unique('patients', 'nik')],
            'full_name' => ['required', 'string', 'max:255'],
            'gender' => ['required', Rule::in(['male', 'female'])],
            'birth_place' => ['nullable', 'string', 'max:120'],
            'birth_date' => ['required', 'date', 'before_or_equal:today'],
            'phone' => ['required', 'string', 'regex:/^\+?[0-9]{8,15}$/', 'max:16'],
            'email' => ['nullable', 'string', 'email', 'max:255', Rule::unique('patients', 'email')],
            'address' => ['required', 'string', 'max:2000'],
        ];
    }
}
