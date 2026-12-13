<?php

namespace App\Exceptions;

use RuntimeException;

class SlotUnavailableException extends RuntimeException
{
    public const DEFAULT_MESSAGE = 'Maaf, jadwal yang Anda pilih baru saja dipesan pasien lain. Silakan pilih jadwal lainnya.';

    public function __construct(string $message = self::DEFAULT_MESSAGE, public readonly string $errorCode = 'SLOT_UNAVAILABLE')
    {
        parent::__construct($message);
    }
}
