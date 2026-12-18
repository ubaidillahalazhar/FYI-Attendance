<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LeaveRequest extends Model
{
    protected $fillable = [
        'employee_id',
        'leave_type',
        'start_date',
        'end_date',
        'total_days',
        'reason',
        'attachment_path',
        'attachment_name',
        'attachment_mime',
        'status',
        'admin_note',
        'reviewed_by',
        'reviewed_at',
    ];

    protected $hidden = [
        'attachment_path',
    ];

    protected $appends = [
        'attachment_url',
    ];

    protected $casts = [
        'start_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
        'total_days' => 'integer',
        'reviewed_at' => 'datetime',
    ];

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function getAttachmentUrlAttribute(): ?string
    {
        if (!$this->attachment_path || !$this->id) {
            return null;
        }

        return "/api/leave-requests/{$this->id}/attachment";
    }
}