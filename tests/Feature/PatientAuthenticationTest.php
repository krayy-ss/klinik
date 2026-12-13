<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PatientAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_patient_can_register_without_privilege_escalation(): void
    {
        $response = $this->postJson('/api/v1/register', [
            'name' => 'Patient Demo',
            'email' => 'patient@example.test',
            'password' => 'Valid-password!123',
            'password_confirmation' => 'Valid-password!123',
            'role' => 'receptionist',
            'nik' => '3200000000000001',
            'full_name' => 'Patient Demo',
            'gender' => 'female',
            'birth_place' => 'Bandung',
            'birth_date' => '1990-01-01',
            'phone' => '+6281234567890',
            'address' => 'Alamat sintetis untuk pengujian',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.role', 'patient')
            ->assertJsonMissingPath('data.user.password');

        $this->assertDatabaseHas('users', [
            'email' => 'patient@example.test',
            'role' => 'patient',
        ]);
        $this->assertDatabaseHas('patients', [
            'nik' => '3200000000000001',
            'email' => 'patient@example.test',
        ]);
    }

    public function test_patient_can_login_and_revoke_the_issued_api_token(): void
    {
        $this->postJson('/api/v1/register', [
            'name' => 'Patient Demo',
            'email' => 'patient@example.test',
            'password' => 'Valid-password!123',
            'password_confirmation' => 'Valid-password!123',
            'nik' => '3200000000000001',
            'full_name' => 'Patient Demo',
            'gender' => 'female',
            'birth_place' => 'Bandung',
            'birth_date' => '1990-01-01',
            'phone' => '+6281234567890',
            'address' => 'Alamat sintetis untuk pengujian',
        ])->assertCreated();

        $login = $this->postJson('/api/v1/login', [
            'email' => 'patient@example.test',
            'password' => 'Valid-password!123',
        ])->assertOk();

        $token = $login->json('data.token');
        $this->assertNotEmpty($token);
        $this->assertDatabaseCount('personal_access_tokens', 1);

        $this->withToken($token)
            ->postJson('/api/v1/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_registration_validation_uses_the_api_error_envelope(): void
    {
        $this->postJson('/api/v1/register', [
            'name' => 'Incomplete Patient',
        ])
            ->assertUnprocessable()
            ->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonPath('error.message', 'Data yang dikirim tidak valid.');

        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('patients', 0);
    }

    public function test_logout_requires_authentication_and_uses_the_api_error_envelope(): void
    {
        $this->postJson('/api/v1/logout')
            ->assertUnauthorized()
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }
}
