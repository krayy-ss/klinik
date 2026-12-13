<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ScheduleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AvailabilityController extends Controller
{
    public function __construct(private readonly ScheduleService $scheduleService) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'doctor_id' => ['required', 'integer', 'exists:doctors,id'],
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        $slots = $this->scheduleService->availableSlots(
            (int) $validated['doctor_id'],
            $validated['date'],
        );

        return response()->json([
            'data' => $slots,
            'meta' => [
                'doctor_id' => (int) $validated['doctor_id'],
                'date' => $validated['date'],
                'snapshot_at' => now()->toIso8601String(),
                'note' => 'Ketersediaan bersifat informasi terkini, bukan jaminan alokasi.',
            ],
        ]);
    }
}
