<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Employee extends Model
{
    protected $fillable = [
        'employee_no',
        'name',
        'email',
        'position',
        'department',
        'employment_type',
        'shift_id',
        'ramadhan_shift_id',
        'avatar_initials',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class, 'shift_id');
    }

    public function ramadhanShift(): BelongsTo
    {
        return $this->belongsTo(Shift::class, 'ramadhan_shift_id');
    }

    public function shifts(): BelongsToMany
    {
        return $this->belongsToMany(Shift::class, 'employee_shifts')
            ->withPivot(['is_ramadhan', 'sort_order'])
            ->withTimestamps()
            ->orderByPivot('is_ramadhan')
            ->orderByPivot('sort_order')
            ->orderBy('shifts.code');
    }

    public function normalShifts(): BelongsToMany
    {
        return $this->belongsToMany(Shift::class, 'employee_shifts')
            ->withPivot(['is_ramadhan', 'sort_order'])
            ->withTimestamps()
            ->wherePivot('is_ramadhan', false)
            ->orderByPivot('sort_order')
            ->orderBy('shifts.code');
    }

    public function ramadhanShifts(): BelongsToMany
    {
        return $this->belongsToMany(Shift::class, 'employee_shifts')
            ->withPivot(['is_ramadhan', 'sort_order'])
            ->withTimestamps()
            ->wherePivot('is_ramadhan', true)
            ->orderByPivot('sort_order')
            ->orderBy('shifts.code');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    public function overtimeRequests(): HasMany
    {
        return $this->hasMany(OvertimeRequest::class);
    }

    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class);
    }

    public function user(): HasOne
    {
        return $this->hasOne(User::class, 'employee_id')->latestOfMany('id');
    }

    public function isDriver(): bool
    {
        return strcasecmp(trim((string) $this->employment_type), 'Driver') === 0;
    }

    public function geofenceGroup(): string
    {
        return $this->isDriver() ? 'driver' : 'office';
    }

    public function allowedGeofenceZones(): Collection
    {
        return GeofenceZone::active()
            ->forGroup($this->geofenceGroup())
            ->orderBy('id')
            ->get();
    }
}