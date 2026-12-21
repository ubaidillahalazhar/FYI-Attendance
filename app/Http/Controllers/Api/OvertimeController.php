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
        $query = OvertimeRequest::with(['employee', 'reviewer:id,name'])
            ->orderByDesc('overtime_date')
            ->orderByDesc('id');

        if ($employeeId = $request->integer('employee_id')) {
            $query->where('employee_id', $employeeId);
        }

        return response()->json(['data' => $query->get()]);
    }

    /** Peserta's own requests (used for history & approval notifications). */
    public function mine(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $request->user()->employee->overtimeRequests()
                ->with('reviewer:id,name')
                ->orderByDesc('overtime_date')
                ->orderByDesc('id')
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
        $startTime = $validated['start_time'] . ':00';
        $endTime = $validated['end_time'] . ':00';

        // Abaikan pengajuan Rejected agar peserta bisa mengajukan ulang di tanggal & jam yang sama.
        $hasOverlap = OvertimeRequest::where('employee_id', $employee->id)
            ->whereDate('overtime_date', $validated['overtime_date'])
            ->where('status', '!=', 'Rejected')
            ->where('start_time', '<', $endTime)
            ->where('end_time', '>', $startTime)
            ->exists();

        if ($hasOverlap) {
            return response()->json([
                'message' => 'Sudah ada pengajuan lembur Pending atau Approved yang bentrok pada tanggal dan jam tersebut.',
            ], 422);
        }

        $start = Carbon::createFromFormat('H:i', $validated['start_time']);
        $end = Carbon::createFromFormat('H:i', $validated['end_time']);
        $durationMinutes = (int) $start->diffInMinutes($end);

        $otRequest = OvertimeRequest::create([
            'employee_id' => $employee->id,
            'overtime_date' => $validated['overtime_date'],
            'start_time' => $startTime,
            'end_time' => $endTime,
            'duration_minutes' => $durationMinutes,
            'reason' => $validated['reason'],
            'status' => 'Pending',
        ]);

        // Attendance is not touched here: overtime only counts once HR approves (see updateStatus).
        return response()->json([
            'message' => 'Overtime request submitted, waiting for HR approval.',
            'data' => $otRequest->fresh(['reviewer:id,name']),
        ], 201);
    }

    public function updateStatus(Request $request, OvertimeRequest $overtimeRequest): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:Pending,Approved,Rejected'],
            'admin_note' => ['nullable', 'required_if:status,Rejected', 'string', 'max:500'],
        ], [
            'admin_note.required_if' => 'Catatan/alasan penolakan wajib diisi agar peserta dapat memperbaiki dan mengajukan ulang lembur.',
        ]);

        $status = $validated['status'];
        $rawNote = isset($validated['admin_note']) ? trim($validated['admin_note']) : '';

        if ($status === 'Rejected' && $rawNote === '') {
            return response()->json([
                'message' => 'Catatan/alasan penolakan wajib diisi agar peserta dapat memperbaiki dan mengajukan ulang lembur.',
            ], 422);
        }

        $overtimeRequest->update([
            'status' => $status,
            'admin_note' => $status === 'Rejected' ? $rawNote : null,
            'reviewed_by' => $status === 'Pending' ? null : $request->user()->id,
            'reviewed_at' => $status === 'Pending' ? null : now(),
        ]);

        // Approve adds the overtime to that day's attendance; Reject/Pending takes it back out.
        Attendance::with('shift')
            ->where('employee_id', $overtimeRequest->employee_id)
            ->whereDate('attendance_date', $overtimeRequest->overtime_date)
            ->first()
            ?->syncOvertime();

        return response()->json([
            'message' => "Overtime request marked as {$status}.",
            'data' => $overtimeRequest->fresh(['employee', 'reviewer:id,name']),
        ]);
    }
}