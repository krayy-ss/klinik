<?php

namespace App\Policies;

use App\Models\MedicalRecord;
use App\Models\User;

class MedicalRecordPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isReceptionist();
    }

    public function view(User $user, MedicalRecord $record): bool
    {
        return $user->isReceptionist() || $this->ownsRecord($user, $record);
    }

    public function create(User $user): bool
    {
        return $user->isReceptionist();
    }

    public function update(User $user, MedicalRecord $record): bool
    {
        return $user->isReceptionist();
    }

    private function ownsRecord(User $user, MedicalRecord $record): bool
    {
        return $user->isPatient()
            && $record->patient !== null
            && $record->patient->user_id === $user->id;
    }
}
