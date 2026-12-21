<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_adjustments', function (Blueprint $table) {
            $table->id();

            // Ganti 'attendances' jika nama tabel presensi Anda berbeda
            $table->foreignId('attendance_id')
                ->constrained('attendances')
                ->cascadeOnDelete();

            // nullOnDelete agar riwayat audit tetap utuh meski akun HR dihapus nanti
            $table->foreignId('edited_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            // Sesuaikan tipe kolom (time / timestamp / string) dengan tabel presensi Anda
            $table->time('old_actual_in')->nullable();
            $table->time('new_actual_in')->nullable();
            $table->time('old_actual_out')->nullable();
            $table->time('new_actual_out')->nullable();

            $table->string('old_remark', 50)->nullable();
            $table->string('new_remark', 50)->nullable();

            $table->text('reason');

            // Log bersifat append-only (permanen), tanpa updated_at
            $table->timestamp('created_at')->useCurrent();

            $table->index(['attendance_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_adjustments');
    }
};