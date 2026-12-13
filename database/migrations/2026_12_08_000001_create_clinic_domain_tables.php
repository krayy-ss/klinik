<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('role', 24)->default('patient')->index();
        });

        Schema::create('patients', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('nik', 16)->unique();
            $table->string('full_name');
            $table->string('gender', 20);
            $table->string('birth_place')->nullable();
            $table->date('birth_date');
            $table->string('phone', 24)->index();
            $table->string('email')->nullable()->unique();
            $table->text('address');
            $table->timestamps();
            $table->index('full_name');
        });

        Schema::create('doctors', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('sip', 64)->unique();
            $table->string('specialty');
            $table->string('phone', 24)->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
            $table->index('name');
        });

        Schema::create('services', function (Blueprint $table): void {
            $table->id();
            $table->string('name')->unique();
            $table->string('code', 32)->unique();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('schedules', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('doctor_id')->constrained()->restrictOnDelete();
            $table->foreignId('service_id')->nullable()->constrained()->nullOnDelete();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->unsignedSmallInteger('slot_duration_minutes');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['doctor_id', 'starts_at', 'ends_at', 'is_active']);
        });

        Schema::create('schedule_slots', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('schedule_id')->constrained()->restrictOnDelete();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->unsignedSmallInteger('capacity')->default(1);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['schedule_id', 'starts_at']);
            $table->index(['starts_at', 'is_active']);
        });

        Schema::create('reservations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('patient_id')->constrained()->restrictOnDelete();
            $table->foreignId('schedule_slot_id')->constrained()->restrictOnDelete();
            $table->string('code', 40)->unique();
            $table->string('status', 24)->default('pending')->index();
            $table->text('complaint')->nullable();
            $table->uuid('idempotency_key')->nullable();
            $table->timestamps();
            $table->unique(['patient_id', 'idempotency_key']);
            $table->index(['schedule_slot_id', 'status']);
            $table->index(['patient_id', 'created_at']);
        });

        Schema::create('queue_counters', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('doctor_id')->constrained()->restrictOnDelete();
            $table->date('queue_date');
            $table->unsignedInteger('last_number')->default(0);
            $table->timestamps();
            $table->unique(['doctor_id', 'queue_date']);
        });

        Schema::create('queues', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reservation_id')->unique()->constrained()->restrictOnDelete();
            $table->foreignId('doctor_id')->constrained()->restrictOnDelete();
            $table->date('queue_date');
            $table->unsignedInteger('number');
            $table->string('status', 24)->default('waiting')->index();
            $table->timestamps();
            $table->unique(['queue_date', 'doctor_id', 'number']);
            $table->index(['queue_date', 'doctor_id', 'status']);
        });

        Schema::create('medical_records', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reservation_id')->unique()->constrained()->restrictOnDelete();
            $table->foreignId('patient_id')->constrained()->restrictOnDelete();
            $table->foreignId('doctor_id')->constrained()->restrictOnDelete();
            $table->foreignId('author_user_id')->constrained('users')->restrictOnDelete();
            $table->text('anamnesis')->nullable();
            $table->text('diagnosis')->nullable();
            $table->text('treatment')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->index(['patient_id', 'created_at']);
            $table->index(['doctor_id', 'created_at']);
        });

        Schema::create('reservation_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reservation_id')->constrained()->restrictOnDelete();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 48);
            $table->json('changes')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['reservation_id', 'created_at']);
            $table->index(['actor_user_id', 'created_at']);
        });

        if (DB::connection()->getDriverName() === 'mysql') {
            DB::statement('ALTER TABLE schedules ADD CONSTRAINT chk_schedules_valid_range CHECK (starts_at < ends_at)');
            DB::statement('ALTER TABLE schedules ADD CONSTRAINT chk_schedules_positive_duration CHECK (slot_duration_minutes > 0)');
            DB::statement('ALTER TABLE schedule_slots ADD CONSTRAINT chk_schedule_slots_valid_range CHECK (starts_at < ends_at)');
            DB::statement('ALTER TABLE schedule_slots ADD CONSTRAINT chk_schedule_slots_positive_capacity CHECK (capacity > 0)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('reservation_logs');
        Schema::dropIfExists('medical_records');
        Schema::dropIfExists('queues');
        Schema::dropIfExists('queue_counters');
        Schema::dropIfExists('reservations');
        Schema::dropIfExists('schedule_slots');
        Schema::dropIfExists('schedules');
        Schema::dropIfExists('services');
        Schema::dropIfExists('doctors');
        Schema::dropIfExists('patients');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropIndex(['role']);
            $table->dropColumn('role');
        });
    }
};
