<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreReservationRequest;
use App\Http\Resources\ReservationResource;
use App\Models\Reservation;
use App\Services\ReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ReservationController extends Controller
{
    public function __construct(private readonly ReservationService $reservationService) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Reservation::class);

        $query = Reservation::query()
            ->with(['patient', 'scheduleSlot.schedule.doctor', 'scheduleSlot.schedule.service', 'queue'])
            ->withExists('medicalRecord')
            ->latest('created_at');

        if ($request->user()->isPatient()) {
            $patientId = $request->user()->patient?->id;
            $query->where('patient_id', $patientId ?? 0);
        } elseif ($request->filled('patient_id')) {
            $query->where('patient_id', $request->integer('patient_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        if ($request->filled('doctor_id')) {
            $doctorId = $request->integer('doctor_id');
            $query->whereHas('scheduleSlot.schedule', fn ($builder) => $builder->where('doctor_id', $doctorId));
        }

        if ($request->filled('date')) {
            $date = $request->date('date');
            $query->whereHas('scheduleSlot', fn ($builder) => $builder->whereDate('starts_at', $date));
        }

        return ReservationResource::collection($query->paginate(20)->withQueryString());
    }

    public function show(Reservation $reservation): ReservationResource
    {
        $this->authorize('view', $reservation);

        return new ReservationResource($reservation->load([
            'patient',
            'scheduleSlot.schedule.doctor',
            'scheduleSlot.schedule.service',
            'queue',
            'medicalRecord',
        ]));
    }

    public function store(StoreReservationRequest $request): JsonResponse
    {
        $reservation = $this->reservationService->create($request->user(), $request->validated());

        return (new ReservationResource($reservation))
            ->response()
            ->setStatusCode(201);
    }

    public function confirm(Request $request, Reservation $reservation): ReservationResource
    {
        $this->authorize('confirm', $reservation);

        return new ReservationResource($this->reservationService->confirm($request->user(), $reservation));
    }

    public function cancel(Request $request, Reservation $reservation): ReservationResource
    {
        $this->authorize('cancel', $reservation);

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $cancelled = $this->reservationService->cancel(
            $request->user(),
            $reservation,
            $validated['reason'] ?? null,
        );

        return new ReservationResource($cancelled);
    }
}
