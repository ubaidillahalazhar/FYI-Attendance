<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->softDeletes();
            $table->foreignId('deleted_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->text('delete_reason')->nullable();
        });

        // Ganti nama index sesuai hasil pengecekan pg_indexes jika berbeda
        DB::statement('ALTER TABLE attendances DROP CONSTRAINT IF EXISTS attendances_employee_id_attendance_date_unique');
        DB::statement('DROP INDEX IF EXISTS attendances_employee_id_attendance_date_unique');

        // Hanya baris aktif (belum dihapus) yang wajib unik per peserta & tanggal
        DB::statement('CREATE UNIQUE INDEX attendances_employee_date_active_unique ON attendances (employee_id, attendance_date) WHERE deleted_at IS NULL');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS attendances_employee_date_active_unique');

        Schema::table('attendances', function (Blueprint $table) {
            $table->dropConstrainedForeignId('deleted_by');
            $table->dropColumn('delete_reason');
            $table->dropSoftDeletes();
        });

        // Catatan: rollback akan gagal bila sudah ada >1 baris terhapus untuk peserta & tanggal yang sama
        Schema::table('attendances', function (Blueprint $table) {
            $table->unique(['employee_id', 'attendance_date']);
        });
    }
};