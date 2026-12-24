<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttendanceReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $employee =$this->employee;
        $shift =$this->shift;
        $role = $employee &&$employee->relationLoaded('user')
            ? $employee->user?->role
            : null;

        $latestAdjustment =$this->relationLoaded('latestAdjustment')
            ? $this->latestAdjustment
            : null;
        $editCount = (int) ($this->adjustments_count ?? ($latestAdjustment ? 1 : 0));

        return [
            'id' => $this->id,
            'employeeId' => $this->employee_id,
            'employeeNo' => $employee?->employee_no,
            'employeeName' => $employee?->name,
            'email' => $employee?->email,
            'role' => $role,
            'employmentType' => $role === 'hr' ? null : $employee?->employment_type,
            'position' => $employee?->position,
            'department' => $employee?->department,
            'date' => optional($this->attendance_date)->format('Y-m-d'),
            'shiftId' => $this->shift_id,
            'shiftCode' => $shift?->code,
            'shiftName' => $shift?->name,
            'shiftIn' => $shift?->shift_in ? substr((string) $shift->shift_in, 0, 5) : null,
            'shiftOut' => $shift?->shift_out ? substr((string) $shift->shift_out, 0, 5) : null,
            'actualIn' => $this->actual_in ? substr($this->actual_in, 0, 5) : '', 'actualOut' =>$this->actual_out ? substr($this->actual_out, 0, 5) : '', 'minuteIn' => (int)$this->minute_in,
            'minuteOut' => (int) $this->minute_out,
            'actualWorkingMinute' => (int) $this->actual_working_minute,
            'shiftScheduleMinute' => (int) $this->shift_schedule_minute,
            'isEarlyOut' => (bool) $this->is_early_out,
            'earlyOutMinutes' => (int) $this->early_out_minutes,
            'isNoClockIn' => (bool) $this->is_no_clock_in,
            'isNoClockOut' => (bool) $this->is_no_clock_out,
            'remark' => $this->remark,
            'overtimeReason' => $this->overtime_reason ?: '-',
            'overtimeStart' => $this->overtime_start ? substr($this->overtime_start, 0, 5) : '-', 'overtimeEnd' =>$this->overtime_end ? substr($this->overtime_end, 0, 5) : '-', 'overtimeMinutes' => (int)$this->overtime_minutes,
            'overtimeHours' => (float) $this->overtime_hours,
            'isEdited' => $editCount > 0, 'editCount' =>$editCount,
            'latestAdjustment' => $latestAdjustment ? [
                'id' => $latestAdjustment->id,
                'editedBy' => $latestAdjustment->edited_by,
                'editorName' => $latestAdjustment->relationLoaded('editor')
                    ? $latestAdjustment->editor?->name
                    : null,
                'oldActualIn' => $latestAdjustment->old_actual_in ? substr($latestAdjustment->old_actual_in, 0, 5) : null,
                'newActualIn' => $latestAdjustment->new_actual_in ? substr($latestAdjustment->new_actual_in, 0, 5) : null,
                'oldActualOut' => $latestAdjustment->old_actual_out ? substr($latestAdjustment->old_actual_out, 0, 5) : null,
                'newActualOut' => $latestAdjustment->new_actual_out ? substr($latestAdjustment->new_actual_out, 0, 5) : null,
                'oldRemark' => $latestAdjustment->old_remark,
                'newRemark' => $latestAdjustment->new_remark,
                'reason' => $latestAdjustment->reason,
                'createdAt' => $latestAdjustment->created_at?->toISOString(),
            ] : null,
        ];
    }
}