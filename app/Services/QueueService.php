<?php

namespace App\Services;

use App\Exceptions\InvalidStatusTransitionException;
use App\Models\Queue;
use App\Models\Reservation;
use App\Models\ReservationLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class QueueService
{
    /** @var array<string, array<int, string>> */
    private const TRANSITIONS = [
        'waiting' => ['called', 'skipped', 'cancelled'],
        'called' => ['in_progress', 'skipped', 'cancelled'],
        'in_progress' => ['completed', 'cancelled'],
        'completed' => [],
        'skipped' => [],
        'cancelled' => [],
    ];

    /** @var array<string, string> */
    private const RESERVATION_STATUS = [
        'called' => 'checked_in',
        'in_progress' => 'in_progress',
        'completed' => 'completed',
        'skipped' => 'no_show',
        'cancelled' => 'cancelled',
    ];

    public function transition(Queue $queue, string $to, User $actor): Queue
    {
        return DB::transaction(function () use ($queue, $to, $actor): Queue {
            /** @var Reservation $reservation */
            $reservation = Reservation::query()
                ->whereKey($queue->reservation_id)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var Queue $locked */
            $locked = Queue::query()->whereKey($queue->id)->lockForUpdate()->firstOrFail();

            $from = $locked->status;

            if (! in_array($to, self::TRANSITIONS[$from] ?? [], true)) {
                throw new InvalidStatusTransitionException($from, $to, 'antrean');
            }

            $locked->update(['status' => $to]);

            $reservationStatus = self::RESERVATION_STATUS[$to];
            $reservation->update(['status' => $reservationStatus]);

            ReservationLog::query()->create([
                'reservation_id' => $reservation->id,
                'actor_user_id' => $actor->id,
                'action' => 'queue_'.$to,
                'changes' => [
                    'queue_status' => ['from' => $from, 'to' => $to],
                    'reservation_status' => $reservationStatus,
                ],
            ]);

            return $locked->refresh()->load(['reservation.patient', 'doctor']);
        }, 3);
    }
}
