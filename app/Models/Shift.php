<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Shift extends Model
{
    protected $fillable = [
        'name',
        'code',
        'flexibility',
        'shift_in',
        'shift_out',
        'schedule_minutes',
        'is_ramadhan',
        'is_selectable',
        'is_active',
    ];

    protected $casts = [
        'schedule_minutes' => 'integer',
        'is_ramadhan' => 'boolean',
        'is_selectable' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class, 'shift_id');
    }

    public function ramadhanEmployees(): HasMany
    {
        return $this->hasMany(Employee::class, 'ramadhan_shift_id');
    }

    public function scopeSelectable(Builder $query): Builder
    {
        return $query
            ->where('is_selectable', true)
            ->where('is_active', true);
    }

    public function scopeNormal(Builder $query): Builder
    {
        return $query->where('is_ramadhan', false);
    }

    public function scopeRamadhan(Builder $query): Builder
    {
        return $query->where('is_ramadhan', true);
    }
}