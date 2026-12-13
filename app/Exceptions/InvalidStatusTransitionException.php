<?php

namespace App\Exceptions;

use RuntimeException;

class InvalidStatusTransitionException extends RuntimeException
{
    public function __construct(
        public readonly string $from,
        public readonly string $to,
        string $entity = 'reservasi',
    ) {
        parent::__construct("Perubahan status {$entity} dari \"{$from}\" ke \"{$to}\" tidak diizinkan.");
    }
}
