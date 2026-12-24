<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Employee */
class EmployeeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employeeNo' => $this->employee_no,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->whenLoaded('user', fn () => $this->user?->role),
            'position' => $this->position,
            'department' => $this->department,
            'employmentType' => $this->employment_type,
            'shiftId' => $this->shift_id,
            'shiftName' => $this->shift?->name,
            'shiftCode' => $this->shift?->code,
            'shiftIn' => $this->shift?->shift_in ? substr((string) $this->shift->shift_in, 0, 5) : null,
            'shiftOut' => $this->shift?->shift_out ? substr((string) $this->shift->shift_out, 0, 5) : null,
            'shiftScheduleMinute' => $this->shift?->schedule_minutes,
            'ramadhanShiftId' => $this->ramadhan_shift_id,
            'ramadhanShiftName' => $this->ramadhanShift?->name,
            'ramadhanShiftCode' => $this->ramadhanShift?->code,
            'ramadhanShiftIn' => $this->ramadhanShift?->shift_in ? substr((string) $this->ramadhanShift->shift_in, 0, 5) : null,
            'ramadhanShiftOut' => $this->ramadhanShift?->shift_out ? substr((string) $this->ramadhanShift->shift_out, 0, 5) : null,
            'ramadhanShiftScheduleMinute' => $this->ramadhanShift?->schedule_minutes,
            'avatarInitials' => $this->avatar_initials,
        ];
    }
}