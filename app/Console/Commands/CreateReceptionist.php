<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

class CreateReceptionist extends Command
{
    protected $signature = 'clinic:create-receptionist
                            {name : Nama petugas}
                            {email : Email login petugas}
                            {--password= : Kata sandi minimal 12 karakter (opsional; ditanyakan bila kosong)}';

    protected $description = 'Membuat akun resepsionis melalui jalur internal (CLI), bukan registrasi publik';

    public function handle(): int
    {
        $payload = [
            'name' => (string) $this->argument('name'),
            'email' => mb_strtolower((string) $this->argument('email')),
            'password' => $this->option('password') ?: $this->secret('Kata sandi (minimal 12 karakter)'),
        ];

        $validator = Validator::make($payload, [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:12'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $user = User::query()->create([
            'name' => $payload['name'],
            'email' => $payload['email'],
            'password' => $payload['password'],
            'role' => User::ROLE_RECEPTIONIST,
        ]);

        $this->info("Akun resepsionis dibuat: {$user->email} (ID {$user->id}).");
        $this->warn('Bagikan kata sandi melalui kanal aman; pengguna wajib menggantinya sesuai kebijakan.');

        return self::SUCCESS;
    }
}


