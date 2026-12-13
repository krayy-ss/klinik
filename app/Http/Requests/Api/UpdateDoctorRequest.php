<?php

namespace App\Http\Requests\Api;

use App\Models\Doctor;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateDoctorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', Doctor::class) ?? false;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        /** @var Doctor $doctor */
        $doctor = $this->route('doctor');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'sip' => ['sometimes', 'required', 'string', 'max:64', Rule::unique('doctors', 'sip')->ignore($doctor->id)],
            'specialty' => ['sometimes', 'required', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'regex:/^\+?[0-9]{8,15}$/', 'max:16'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
