<?php

namespace App\Models;

use App\Services\AttendanceCalculatorService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Attendance extends Model
{
    use SoftDeletes;

    public const LEAVE_REMARKS = ['Izin', 'Sakit', 'Cuti'];

    protected $fillable = [
        'employee_id',
        'shift_id',
        'attendance_date',
        'actual_in',
        'actual_out',
        'clock_in_lat',
        'clock_in_lng',
        'clock_out_lat',
        'clock_out_lng',
        'distance_in_meters',
        'minute_in',
        'minute_out',
        'actual_working_minute',
        'shift_schedule_minute',
        'is_early_out',
        'early_out_minutes',
        'is_no_clock_in',
        'is_no_clock_out',
        'remark',
        'overtime_reason',
        'overtime_start',
        'overtime_end',
        'overtime_minutes',
        'overtime_hours',
        'deleted_by',
        'delete_reason',
    ];

    protected $casts = [
        'attendance_date' => 'date:Y-m-d',
        'overtime_hours' => 'float',
        'is_early_out' => 'boolean',
        'early_out_minutes' => 'integer',
        'is_no_clock_in' => 'boolean',
        'is_no_clock_out' => 'boolean',
    ];

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function adjustments(): HasMany
    {
        return $this->hasMany(AttendanceAdjustment::class, 'attendance_id')
            ->orderByDesc('id');
    }

    public function latestAdjustment(): HasOne
    {
        // Tabel bersifat append-only, sehingga latestOfMany() berdasarkan id paling akurat di PostgreSQL
        return $this->hasOne(AttendanceAdjustment::class, 'attendance_id')
            ->latestOfMany();
    }

    public function deletedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'deleted_by');
    }

    public function isLeave(): bool
    {
        return in_array($this->remark, self::LEAVE_REMARKS, true);
    }

    /**
     * Overtime on the attendance row = sum of APPROVED requests for that day.
     * Pending/Rejected requests never count. Call after an approval change or a new row.
     */
    public function syncOvertime(): void
    {
        $this->loadMissing('shift');

        $approved = OvertimeRequest::where('employee_id', $this->employee_id)
            ->whereDate('overtime_date', $this->attendance_date)
            ->where('status', 'Approved')
            ->get();
        $minutes = (int) $approved->sum('duration_minutes');

        $overtimeData = [
            'overtime_reason' => $approved->pluck('reason')->implode('; ') ?: null,
            'overtime_start' => $approved->min('start_time'),
            'overtime_end' => $approved->max('end_time'),
            'overtime_minutes' => $minutes,
            'overtime_hours' => round($minutes / 60, 2),
        ];

        // Jangan timpa baris Izin/Sakit/Cuti (tanpa clock-in/clock-out) menjadi Absent
        if ($this->isLeave() && !$this->actual_in && !$this->actual_out) {
            $this->update($overtimeData);
            return;
        }

        $metrics = app(AttendanceCalculatorService::class)->calculate(
            $this->shift->shift_in,
            $this->shift->shift_out,
            $this->actual_in,
            $this->actual_out,
            $this->shift->schedule_minutes,
            $minutes,
            (bool) $this->is_no_clock_in,
            (bool) $this->is_no_clock_out
        );

        $this->update([
            ...$overtimeData,
            ...$metrics,
        ]);
    }
}