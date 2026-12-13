<?php

namespace App\Policies;

use App\Models\Reservation;
use App\Models\User;

class ReservationPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Reservation $reservation): bool
    {
        return $this->ownsReservation($user, $reservation) || $user->isReceptionist();
    }

    public function create(User $user): bool
    {
        return $user->isPatient() || $user->isReceptionist();
    }

    public function cancel(User $user, Reservation $reservation): bool
    {
        return $this->ownsReservation($user, $reservation) || $user->isReceptionist();
    }

    public function confirm(User $user, Reservation $reservation): bool
    {
        return $user->isReceptionist();
    }

    private function ownsReservation(User $user, Reservation $reservation): bool
    {
        return $user->isPatient()
            && $reservation->patient !== null
            && $reservation->patient->user_id === $user->id;
    }
}
