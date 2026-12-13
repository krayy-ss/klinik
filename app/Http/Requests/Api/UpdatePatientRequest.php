<?php

namespace App\Http\Requests\Api;

use App\Models\Patient;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePatientRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        /** @var Patient $patient */
        $patient = $this->route('patient');

        return [
            'full_name' => ['sometimes', 'required', 'string', 'max:255'],
            'gender' => ['sometimes', 'required', Rule::in(['male', 'female'])],
            'birth_place' => ['sometimes', 'nullable', 'string', 'max:120'],
            'birth_date' => ['sometimes', 'required', 'date', 'before_or_equal:today'],
            'phone' => ['sometimes', 'required', 'string', 'regex:/^\+?[0-9]{8,15}$/', 'max:16'],
            'email' => ['sometimes', 'nullable', 'string', 'email', 'max:255', Rule::unique('patients', 'email')->ignore($patient->id)],
            'address' => ['sometimes', 'required', 'string', 'max:2000'],
            'nik' => ['sometimes', 'required', 'string', 'digits:16', Rule::unique('patients', 'nik')->ignore($patient->id)],
        ];
    }
}
