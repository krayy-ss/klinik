<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreMedicalRecordRequest;
use App\Http\Requests\Api\UpdateMedicalRecordRequest;
use App\Http\Resources\MedicalRecordResource;
use App\Models\MedicalRecord;
use App\Models\Reservation;
use App\Services\MedicalRecordService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class MedicalRecordController extends Controller
{
    public function __construct(private readonly MedicalRecordService $medicalRecordService) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', MedicalRecord::class);

        $query = MedicalRecord::query()
            ->with(['patient', 'doctor', 'author'])
            ->latest('created_at');

        if ($request->filled('patient_id')) {
            $query->where('patient_id', $request->integer('patient_id'));
        }

        if ($request->filled('date')) {
            $date = $request->date('date');
            $query->whereHas('reservation.scheduleSlot', fn ($builder) => $builder->whereDate('starts_at', $date));
        }

        if ($search = $request->string('q')->trim()->toString()) {
            $query->whereHas('patient', fn ($builder) => $builder->where('full_name', 'like', "%{$search}%"));
        }

        return MedicalRecordResource::collection($query->paginate(20)->withQueryString());
    }

    public function show(MedicalRecord $medicalRecord): MedicalRecordResource
    {
        $this->authorize('view', $medicalRecord);

        return new MedicalRecordResource($medicalRecord->load(['patient', 'doctor', 'author']));
    }

    public function showForReservation(Reservation $reservation): MedicalRecordResource|JsonResponse
    {
        $this->authorize('view', $reservation);

        $record = $reservation->medicalRecord;

        if ($record === null) {
            return response()->json([
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Rekam medis untuk reservasi ini belum tersedia.',
                ],
            ], 404);
        }

        $this->authorize('view', $record);

        return new MedicalRecordResource($record->load(['patient', 'doctor', 'author']));
    }

    public function store(StoreMedicalRecordRequest $request): JsonResponse
    {
        $record = $this->medicalRecordService->create($request->user(), $request->validated());

        return (new MedicalRecordResource($record))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateMedicalRecordRequest $request, MedicalRecord $medicalRecord): MedicalRecordResource
    {
        $updated = $this->medicalRecordService->update(
            $medicalRecord,
            $request->validated(),
            $request->user(),
        );

        return new MedicalRecordResource($updated);
    }
}
