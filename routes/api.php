<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AvailabilityController;
use App\Http\Controllers\Api\DoctorController;
use App\Http\Controllers\Api\MedicalRecordController;
use App\Http\Controllers\Api\PatientController;
use App\Http\Controllers\Api\QueueController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ReservationController;
use App\Http\Controllers\Api\ScheduleController;
use App\Http\Controllers\Api\ServiceController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function (): void {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [PatientController::class, 'me']);

        Route::get('/doctors', [DoctorController::class, 'index']);
        Route::get('/doctors/{doctor}', [DoctorController::class, 'show']);
        Route::get('/services', [ServiceController::class, 'index']);
        Route::get('/services/{service}', [ServiceController::class, 'show']);

        Route::get('/doctors/{doctor}/schedules', [ScheduleController::class, 'forDoctor']);
        Route::get('/schedules', [ScheduleController::class, 'index']);
        Route::get('/schedules/{schedule}', [ScheduleController::class, 'show']);
        Route::get('/available-slots', [AvailabilityController::class, 'index']);

        Route::get('/patients/{patient}', [PatientController::class, 'show']);
        Route::put('/patients/{patient}', [PatientController::class, 'update']);

        Route::get('/reservations', [ReservationController::class, 'index']);
        Route::post('/reservations', [ReservationController::class, 'store']);
        Route::get('/reservations/{reservation}', [ReservationController::class, 'show']);
        Route::patch('/reservations/{reservation}/cancel', [ReservationController::class, 'cancel']);

        Route::get('/reservations/{reservation}/medical-record', [MedicalRecordController::class, 'showForReservation']);
        Route::get('/medical-records/{medicalRecord}', [MedicalRecordController::class, 'show']);

        Route::middleware('role:receptionist')->group(function (): void {
            Route::get('/patients', [PatientController::class, 'index']);
            Route::post('/patients', [PatientController::class, 'store']);

            Route::post('/doctors', [DoctorController::class, 'store']);
            Route::put('/doctors/{doctor}', [DoctorController::class, 'update']);
            Route::post('/services', [ServiceController::class, 'store']);
            Route::put('/services/{service}', [ServiceController::class, 'update']);

            Route::post('/schedules', [ScheduleController::class, 'store']);
            Route::put('/schedules/{schedule}', [ScheduleController::class, 'update']);

            Route::get('/queues', [QueueController::class, 'index']);
            Route::patch('/reservations/{reservation}/confirm', [ReservationController::class, 'confirm']);
            Route::patch('/queues/{queue}/status', [QueueController::class, 'updateStatus']);
            Route::patch('/queues/{queue}/call', [QueueController::class, 'call']);
            Route::patch('/queues/{queue}/start', [QueueController::class, 'start']);
            Route::patch('/queues/{queue}/complete', [QueueController::class, 'complete']);

            Route::post('/medical-records', [MedicalRecordController::class, 'store']);
            Route::get('/medical-records', [MedicalRecordController::class, 'index']);
            Route::put('/medical-records/{medicalRecord}', [MedicalRecordController::class, 'update']);

            Route::get('/reports/summary', [ReportController::class, 'summary']);
        });
    });
});
