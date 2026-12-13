<?php

namespace App\Services;

use App\Models\Patient;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\NewAccessToken;
use Laravel\Sanctum\PersonalAccessToken;

class AuthService
{
    /** @return array{user: User, patient: Patient} */
    public function registerPatient(array $attributes): array
    {
        return DB::transaction(function () use ($attributes): array {
            $user = User::create([
                'name' => $attributes['name'],
                'email' => mb_strtolower($attributes['email']),
                'password' => $attributes['password'],
                'role' => 'patient',
            ]);

            $patient = $user->patient()->create([
                'nik' => $attributes['nik'],
                'full_name' => $attributes['full_name'],
                'gender' => $attributes['gender'],
                'birth_place' => $attributes['birth_place'] ?? null,
                'birth_date' => $attributes['birth_date'],
                'phone' => $attributes['phone'],
                'email' => mb_strtolower($attributes['email']),
                'address' => $attributes['address'],
            ]);

            return compact('user', 'patient');
        });
    }

    public function issueToken(string $email, string $password): ?NewAccessToken
    {
        $user = User::query()->where('email', mb_strtolower($email))->first();

        if ($user === null || ! Hash::check($password, $user->password)) {
            return null;
        }

        return $user->createToken('smart-clinic-api');
    }

    public function revokeCurrentToken(User $user): void
    {
        $token = $user->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }
    }
}
