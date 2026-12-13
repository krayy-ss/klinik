<?php

namespace App\Policies;

use App\Models\Patient;
use App\Models\User;

class PatientPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isReceptionist();
    }

    public function view(User $user, Patient $patient): bool
    {
        return $user->isReceptionist() || $patient->user_id === $user->id;
    }

    public function create(User $user): bool
    {
        return $user->isReceptionist();
    }

    public function update(User $user, Patient $patient): bool
    {
        return $user->isReceptionist() || $patient->user_id === $user->id;
    }
}
