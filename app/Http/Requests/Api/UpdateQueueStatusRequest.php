<?php

namespace App\Http\Requests\Api;

use App\Models\Queue;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQueueStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', Queue::class) ?? false;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'status' => ['required', 'string', Rule::in(['called', 'in_progress', 'completed', 'skipped', 'cancelled'])],
        ];
    }
}
