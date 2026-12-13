<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Api\LoginRequest;
use App\Http\Requests\Api\RegisterPatientRequest;
use App\Models\User;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;

class AuthController
{
    public function __construct(private readonly AuthService $authService) {}

    public function register(RegisterPatientRequest $request): JsonResponse
    {
        $result = $this->authService->registerPatient($request->validated());

        return response()->json([
            'data' => [
                'user' => $this->userData($result['user']),
                'patient' => [
                    'id' => $result['patient']->id,
                    'full_name' => $result['patient']->full_name,
                ],
            ],
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $token = $this->authService->issueToken(
            $request->string('email')->toString(),
            $request->string('password')->toString(),
        );

        if ($token === null) {
            return response()->json([
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Email atau kata sandi tidak sesuai.',
                ],
            ], 401);
        }

        return response()->json([
            'data' => [
                'token' => $token->plainTextToken,
                'user' => $this->userData($token->accessToken->tokenable),
            ],
        ]);
    }

    public function logout(): JsonResponse
    {
        $this->authService->revokeCurrentToken(request()->user());

        return response()->json([
            'data' => ['message' => 'Berhasil keluar.'],
        ]);
    }

    /** @return array{id: int, name: string, email: string, role: string} */
    private function userData(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
        ];
    }
}
