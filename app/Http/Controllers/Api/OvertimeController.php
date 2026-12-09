<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\OvertimeRequest;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OvertimeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = OvertimeRequest::with('employee')->orderByDesc('overtime_date');

        if ($employeeId = $request->integer('employee_id')) {
            $query->where('employee_id', $employeeId);
        }

        return response()->json(['data' => $query->get()]);
    }

    /** Peserta's own requests (used for approval notifications). */
    public function mine(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $request->user()->employee->overtimeRequests()
                ->orderByDesc('overtime_date')
                ->limit(50)
                ->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->user()->employee->employment_type === 'Magang') {
            return response()->json(['message' => 'Peserta magang tidak dapat mengajukan lembur.'], 403);
        }

        $validated = $request->validate([
            'overtime_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $employee = $request->user()->employee;
        $start = Carbon::createFromFormat('H:i', $validated['start_time']);
        $end = Carbon::createFromFormat('H:i', $validated['end_time']);
        $durationMinutes = (int) $start->diffInMinutes($end);

        $otRequest = OvertimeRequest::create([
            'employee_id' => $employee->id,
            'overtime_date' => $validated['overtime_date'],
            'start_time' => $validated['start_time'] . ':00',
            'end_time' => $validated['end_time'] . ':00',
            'duration_minutes' => $durationMinutes,
            'reason' => $validated['reason'],
            'status' => 'Pending',
        ]);

        // Attendance is not touched here: overtime only counts once HR approves (see updateStatus).
        return response()->json([
            'message' => 'Overtime request submitted, waiting for HR approval.',
            'data' => $otRequest,
        ], 201);
    }

    public function updateStatus(Request $request, OvertimeRequest $overtimeRequest): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:Pending,Approved,Rejected'],
        ]);

        $overtimeRequest->update(['status' => $validated['status']]);

        // Approve adds the overtime to that day's attendance; Reject/Pending takes it back out.
        Attendance::with('shift')
            ->where('employee_id', $overtimeRequest->employee_id)
            ->whereDate('attendance_date', $overtimeRequest->overtime_date)
            ->first()
            ?->syncOvertime();

        return response()->json([
            'message' => "Overtime request marked as {$validated['status']}.",
            'data' => $overtimeRequest,
        ]);
    }
}
