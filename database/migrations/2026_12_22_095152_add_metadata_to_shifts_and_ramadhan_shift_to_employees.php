<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            if (!Schema::hasColumn('shifts', 'code')) {
                $table->string('code', 50)->nullable()->unique()->after('name');
            }
            if (!Schema::hasColumn('shifts', 'flexibility')) {
                $table->string('flexibility', 30)->default('Static')->after('code');
            }
            if (!Schema::hasColumn('shifts', 'is_ramadhan')) {
                $table->boolean('is_ramadhan')->default(false)->after('schedule_minutes');
            }
            if (!Schema::hasColumn('shifts', 'is_selectable')) {
                $table->boolean('is_selectable')->default(false)->after('is_ramadhan');
            }
            if (!Schema::hasColumn('shifts', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('is_selectable');
            }
        });

        Schema::table('employees', function (Blueprint $table) {
            if (!Schema::hasColumn('employees', 'ramadhan_shift_id')) {
                $table->foreignId('ramadhan_shift_id')
                    ->nullable()
                    ->after('shift_id')
                    ->constrained('shifts')
                    ->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            if (Schema::hasColumn('employees', 'ramadhan_shift_id')) {
                $table->dropConstrainedForeignId('ramadhan_shift_id');
            }
        });

        Schema::table('shifts', function (Blueprint $table) {
            foreach (['is_active', 'is_selectable', 'is_ramadhan', 'flexibility', 'code'] as $column) {
                if (Schema::hasColumn('shifts', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};