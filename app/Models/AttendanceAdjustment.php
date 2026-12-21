<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttendanceAdjustment extends Model
{
    public $timestamps = false;

    public const CREATED_AT = 'created_at';
    public const UPDATED_AT = null;

    protected $fillable = [
        'attendance_id',
        'edited_by',
        'old_actual_in',
        'new_actual_in',
        'old_actual_out',
        'new_actual_out',
        'old_remark',
        'new_remark',
        'reason',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }

    public function attendance(): BelongsTo
    {
        // Ganti Attendance::class jika nama model presensi Anda berbeda
        return $this->belongsTo(Attendance::class, 'attendance_id');
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'edited_by');
    }
}