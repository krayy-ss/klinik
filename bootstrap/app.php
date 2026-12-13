<?php

use App\Exceptions\InvalidStatusTransitionException;
use App\Exceptions\ScheduleConflictException;
use App\Exceptions\SlotUnavailableException;
use App\Http\Middleware\EnsureUserHasRole;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'role' => EnsureUserHasRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $error = static fn (string $code, string $message, int $status, array $details = []): JsonResponse => response()->json(
            array_filter([
                'error' => array_filter([
                    'code' => $code,
                    'message' => $message,
                    'details' => $details,
                ], static fn (mixed $value): bool => $value !== [] && $value !== null),
            ]),
            $status,
        );

        $exceptions->render(function (ValidationException $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return $error('VALIDATION_ERROR', 'Data yang dikirim tidak valid.', 422, $exception->errors());
        });

        $exceptions->render(function (AuthenticationException $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return $error('UNAUTHENTICATED', 'Autentikasi diperlukan.', 401);
        });

        $exceptions->render(function (AuthorizationException $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return $error('FORBIDDEN', 'Anda tidak berhak mengakses resource ini.', 403);
        });

        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return $error('NOT_FOUND', 'Resource yang diminta tidak ditemukan.', 404);
        });

        $exceptions->render(function (ThrottleRequestsException $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return $error('TOO_MANY_REQUESTS', 'Terlalu banyak permintaan. Silakan coba lagi nanti.', 429);
        });

        $exceptions->render(function (SlotUnavailableException $exception, Request $request) use ($error): JsonResponse {
            return $error($exception->errorCode, $exception->getMessage(), 409);
        });

        $exceptions->render(function (InvalidStatusTransitionException $exception, Request $request) use ($error): JsonResponse {
            return $error('INVALID_STATUS_TRANSITION', $exception->getMessage(), 409);
        });

        $exceptions->render(function (ScheduleConflictException $exception, Request $request) use ($error): JsonResponse {
            return $error('SCHEDULE_CONFLICT', $exception->getMessage(), 409);
        });

        $exceptions->render(function (HttpExceptionInterface $exception, Request $request) use ($error): ?JsonResponse {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $status = $exception->getStatusCode();
            $code = match ($status) {
                404 => 'NOT_FOUND',
                405 => 'METHOD_NOT_ALLOWED',
                429 => 'TOO_MANY_REQUESTS',
                default => 'HTTP_ERROR',
            };
            $message = $status === 404
                ? 'Resource yang diminta tidak ditemukan.'
                : ($exception->getMessage() !== '' ? $exception->getMessage() : 'Permintaan tidak dapat diproses.');

            return $error($code, $message, $status);
        });
    })->create();
