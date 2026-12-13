<?php

namespace App\Exceptions;

use RuntimeException;

class ScheduleConflictException extends RuntimeException
{
    public function __construct(string $message = 'Jadwal bertumpang tindih atau sedang dipakai reservasi sehingga tidak dapat diubah.')
    {
        parent::__construct($message);
    }
}
