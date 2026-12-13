<?php

namespace Tests\Unit;

use App\Models\Doctor;
use App\Models\MedicalRecord;
use App\Models\Patient;
use App\Models\Queue;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\ScheduleSlot;
use App\Models\Service;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ModelRelationshipsTest extends TestCase
{
    #[DataProvider('relationshipProvider')]
    public function test_clinic_models_expose_expected_eloquent_relationships(
        object $model,
        string $relationship,
        string $relationType,
    ): void {
        $this->assertInstanceOf($relationType, $model->{$relationship}());
    }

    public static function relationshipProvider(): array
    {
        return [
            'user patient' => [new User, 'patient', HasOne::class],
            'patient user' => [new Patient, 'user', BelongsTo::class],
            'patient reservations' => [new Patient, 'reservations', HasMany::class],
            'doctor schedules' => [new Doctor, 'schedules', HasMany::class],
            'service schedules' => [new Service, 'schedules', HasMany::class],
            'schedule doctor' => [new Schedule, 'doctor', BelongsTo::class],
            'schedule slots' => [new Schedule, 'slots', HasMany::class],
            'slot reservations' => [new ScheduleSlot, 'reservations', HasMany::class],
            'reservation patient' => [new Reservation, 'patient', BelongsTo::class],
            'reservation slot' => [new Reservation, 'scheduleSlot', BelongsTo::class],
            'reservation queue' => [new Reservation, 'queue', HasOne::class],
            'reservation medical record' => [new Reservation, 'medicalRecord', HasOne::class],
            'reservation logs' => [new Reservation, 'logs', HasMany::class],
            'queue reservation' => [new Queue, 'reservation', BelongsTo::class],
            'medical record reservation' => [new MedicalRecord, 'reservation', BelongsTo::class],
        ];
    }
}
