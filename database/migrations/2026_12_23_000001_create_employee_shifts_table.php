<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('employee_shifts')) {
            Schema::create('employee_shifts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
                $table->foreignId('shift_id')->constrained('shifts')->cascadeOnDelete();
                $table->boolean('is_ramadhan')->default(false);
                $table->unsignedTinyInteger('sort_order')->default(1);
                $table->timestamps();

                $table->unique(['employee_id', 'shift_id']);
                $table->index(['employee_id', 'is_ramadhan']);
            });
        }

        // Backfill data shift lama dari kolom employees.shift_id & employees.ramadhan_shift_id
        $hasNormal = Schema::hasColumn('employees', 'shift_id');
        $hasRamadhan = Schema::hasColumn('employees', 'ramadhan_shift_id');

        if (!$hasNormal && !$hasRamadhan) {
            return;
        }

        $selectCols = ['id'];
        if ($hasNormal) {
            $selectCols[] = 'shift_id';
        }
        if ($hasRamadhan) {
            $selectCols[] = 'ramadhan_shift_id';
        }

        $shiftMap = DB::table('shifts')->pluck('is_ramadhan', 'id');
        $now = now();

        DB::table('employees')
            ->select($selectCols)
            ->orderBy('id')
            ->chunkById(200, function ($employees) use ($hasNormal, $hasRamadhan, $shiftMap, $now) {
                $rows = [];

                foreach ($employees as $emp) {
                    if ($hasNormal && !empty($emp->shift_id) && $shiftMap->has($emp->shift_id)) {
                        $rows[] = [
                            'employee_id' => $emp->id,
                            'shift_id' => (int) $emp->shift_id,
                            'is_ramadhan' => (bool) $shiftMap->get($emp->shift_id),
                            'sort_order' => 1,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }

                    if ($hasRamadhan && !empty($emp->ramadhan_shift_id) && $shiftMap->has($emp->ramadhan_shift_id)) {
                        $rows[] = [
                            'employee_id' => $emp->id,
                            'shift_id' => (int) $emp->ramadhan_shift_id,
                            'is_ramadhan' => (bool) $shiftMap->get($emp->ramadhan_shift_id),
                            'sort_order' => 1,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }

                if (!empty($rows)) {
                    DB::table('employee_shifts')->insertOrIgnore($rows);
                }
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_shifts');
    }
};