<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class SeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_default_seeder_does_not_create_a_shared_demo_login(): void
    {
        Artisan::call('db:seed', [
            '--class' => 'Database\\Seeders\\DatabaseSeeder',
            '--no-interaction' => true,
        ]);

        $this->assertDatabaseCount('users', 0);
    }
}
