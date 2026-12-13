<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\UpdateQueueStatusRequest;
use App\Http\Resources\QueueResource;
use App\Models\Queue;
use App\Services\QueueService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class QueueController extends Controller
{
    public function __construct(private readonly QueueService $queueService) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Queue::class);

        $date = $request->filled('date')
            ? $request->date('date')->toDateString()
            : now()->toDateString();

        $query = Queue::query()
            ->with(['doctor', 'reservation.patient'])
            ->whereDate('queue_date', $date)
            ->orderBy('number');

        if ($request->filled('doctor_id')) {
            $query->where('doctor_id', $request->integer('doctor_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        return QueueResource::collection($query->get());
    }

    public function updateStatus(UpdateQueueStatusRequest $request, Queue $queue): QueueResource
    {
        $updated = $this->queueService->transition(
            $queue,
            $request->string('status')->toString(),
            $request->user(),
        );

        return new QueueResource($updated);
    }

    public function call(Queue $queue): QueueResource
    {
        $this->authorize('update', Queue::class);

        return new QueueResource($this->queueService->transition($queue, 'called', request()->user()));
    }

    public function start(Queue $queue): QueueResource
    {
        $this->authorize('update', Queue::class);

        return new QueueResource($this->queueService->transition($queue, 'in_progress', request()->user()));
    }

    public function complete(Queue $queue): QueueResource
    {
        $this->authorize('update', Queue::class);

        return new QueueResource($this->queueService->transition($queue, 'completed', request()->user()));
    }
}
