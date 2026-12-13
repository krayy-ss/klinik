<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Doctor;
use App\Models\Patient;
use App\Models\Queue;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\ScheduleSlot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    public function summary(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Queue::class);

        $validated = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $date = $validated['date'] ?? now()->toDateString();

        $reservationCounts = Reservation::query()
            ->select('status', DB::raw('count(*) as total'))
            ->whereHas('scheduleSlot', fn ($query) => $query->whereDate('starts_at', $date))
            ->groupBy('status')
            ->pluck('total', 'status');

        $queueCounts = Queue::query()
            ->select('status', DB::raw('count(*) as total'))
            ->whereDate('queue_date', $date)
            ->groupBy('status')
            ->pluck('total', 'status');

        $slots = ScheduleSlot::query()
            ->whereHas('schedule', fn ($query) => $query->where('is_active', true))
            ->whereDate('starts_at', $date)
            ->get(['capacity']);

        $activeStatuses = config('clinic.active_reservation_statuses');

        $bookedToday = Reservation::query()
            ->whereIn('status', $activeStatuses)
            ->whereHas('scheduleSlot', fn ($query) => $query->whereDate('starts_at', $date))
            ->count();

        return response()->json([
            'data' => [
                'date' => $date,
                'reservations' => $reservationCounts,
                'queues' => $queueCounts,
                'capacity' => [
                    'slots' => $slots->count(),
                    'total' => (int) $slots->sum('capacity'),
                    'booked_active' => $bookedToday,
                    'remaining' => max(0, (int) $slots->sum('capacity') - $bookedToday),
                ],
                'totals' => [
                    'patients' => Patient::query()->count(),
                    'active_doctors' => Doctor::query()->where('is_active', true)->count(),
                    'active_schedules' => Schedule::query()->where('is_active', true)->count(),
                    'upcoming_reservations' => Reservation::query()
                        ->whereIn('status', $activeStatuses)
                        ->whereHas('scheduleSlot', fn ($query) => $query->whereBetween('starts_at', [now(), now()->addDays(7)]))
                        ->count(),
                ],
            ],
        ]);
    }
}
