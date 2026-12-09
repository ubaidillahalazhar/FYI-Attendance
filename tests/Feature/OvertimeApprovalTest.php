<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\Shift;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OvertimeApprovalTest extends TestCase
{
    use RefreshDatabase;

    public function test_overtime_counts_only_while_approved(): void
    {
        $shift = Shift::create(['name' => 'Pagi', 'shift_in' => '08:00', 'shift_out' => '17:00', 'schedule_minutes' => 540]);
        $emp = Employee::create([
            'employee_no' => 'EMP-1', 'name' => 'Emp', 'email' => 'e@x.id', 'position' => 'Intern',
            'department' => 'IT', 'employment_type' => 'Outsourcing', 'shift_id' => $shift->id, 'is_active' => true,
        ]);
        $peserta = User::factory()->create(['email' => 'e@x.id', 'role' => 'peserta', 'employee_id' => $emp->id]);
        $hr = User::factory()->create(['email' => 'hr@x.id', 'role' => 'hr']);
        $att = Attendance::create([
            'employee_id' => $emp->id, 'shift_id' => $shift->id, 'attendance_date' => now()->toDateString(),
            'actual_in' => '08:00:00', 'actual_out' => '19:00:00', 'remark' => 'Present',
        ]);

        Sanctum::actingAs($peserta);
        $id = $this->postJson('/api/overtime-requests', [
            'overtime_date' => now()->toDateString(), 'start_time' => '17:00', 'end_time' => '19:00', 'reason' => 'Deadline',
        ])->assertCreated()->json('data.id');
        $this->assertSame(0, $att->fresh()->overtime_minutes, 'pending must not count');

        Sanctum::actingAs($hr);
        $this->patchJson("/api/overtime-requests/$id/status", ['status' => 'Approved'])->assertOk();
        $this->assertSame(120, $att->fresh()->overtime_minutes);
        $this->assertSame('Overtime', $att->fresh()->remark);

        // peserta sees the decision (drives the "approved by HR" notification)
        Sanctum::actingAs($peserta);
        $this->getJson('/api/me/overtime-requests')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.status', 'Approved');
        Sanctum::actingAs($hr);

        $this->patchJson("/api/overtime-requests/$id/status", ['status' => 'Rejected'])->assertOk();
        $this->assertSame(0, $att->fresh()->overtime_minutes);
        $this->assertSame('Present', $att->fresh()->remark);
        $this->assertNull($att->fresh()->overtime_reason);

        $this->getJson('/api/employees')->assertJsonPath('data.0.employmentType', 'Outsourcing');
    }

    public function test_magang_cannot_request_overtime(): void
    {
        $shift = Shift::create(['name' => 'Pagi', 'shift_in' => '08:00', 'shift_out' => '17:00', 'schedule_minutes' => 540]);
        $emp = Employee::create([
            'employee_no' => 'MAG-1', 'name' => 'Intern', 'email' => 'm@x.id', 'position' => 'QA Intern',
            'department' => 'IT', 'employment_type' => 'Magang', 'shift_id' => $shift->id, 'is_active' => true,
        ]);
        Sanctum::actingAs(User::factory()->create(['email' => 'm@x.id', 'role' => 'peserta', 'employee_id' => $emp->id]));

        $this->postJson('/api/overtime-requests', [
            'overtime_date' => now()->toDateString(), 'start_time' => '17:00', 'end_time' => '19:00', 'reason' => 'x',
        ])->assertForbidden();
        $this->assertDatabaseCount('overtime_requests', 0);
    }
}
