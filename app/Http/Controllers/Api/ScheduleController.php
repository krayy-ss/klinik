<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreScheduleRequest;
use App\Http\Requests\Api\UpdateScheduleRequest;
use App\Http\Resources\ScheduleResource;
use App\Models\Doctor;
use App\Models\Schedule;
use App\Services\ScheduleService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ScheduleController extends Controller
{
    public function __construct(private readonly ScheduleService $scheduleService) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return $this->collectionFor($request);
    }

    public function forDoctor(Doctor $doctor, Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return $this->collectionFor($request, $doctor->id);
    }

    private function collectionFor(Request $request, ?int $doctorId = null): AnonymousResourceCollection
    {
        $query = Schedule::query()
            ->with(['doctor', 'service', 'slots'])
            ->orderBy('starts_at');

        $doctorId ??= $request->filled('doctor_id') ? $request->integer('doctor_id') : null;

        if ($doctorId !== null) {
            $query->where('doctor_id', $doctorId);
        }

        if ($request->filled('date')) {
            $query->whereDate('starts_at', $request->date('date'));
        }

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        return ScheduleResource::collection($query->paginate(20)->withQueryString());
    }

    public function show(Schedule $schedule): ScheduleResource
    {
        return new ScheduleResource($schedule->load(['doctor', 'service', 'slots']));
    }

    public function store(StoreScheduleRequest $request): ScheduleResource
    {
        $schedule = $this->scheduleService->create($request->validated());

        return new ScheduleResource($schedule);
    }

    public function update(UpdateScheduleRequest $request, Schedule $schedule): ScheduleResource
    {
        $updated = $this->scheduleService->update($schedule, $request->validated());

        return new ScheduleResource($updated);
    }
}
