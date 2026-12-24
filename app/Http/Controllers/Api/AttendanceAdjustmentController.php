<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AttendanceReportResource;
use App\Models\Attendance;
use App\Models\AttendanceAdjustment;
use App\Models\Employee;
use App\Services\AttendanceCalculatorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class AttendanceAdjustmentController extends Controller
{
    public function __construct(
        private readonly AttendanceCalculatorService $calculatorService
    ) {}

    /**
     * Upsert koreksi jam presensi (mendukung edit baris eksisting maupun tanggal Absent).
     * Route: POST /api/admin/attendances/adjust
     */
    public function adjust(Request $request): JsonResponse
    {
        Gate::authorize('hr');

        $validated = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'actual_in' => ['nullable', 'date_format:H:i'],
            'actual_out' => ['nullable', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:500'],
            'confirm_override_leave' => ['nullable', 'boolean'],
        ]);

        return $this->applyAdjustment(
            editorId: (int) $request->user()->id,
            employeeId: (int) $validated['employee_id'],
            date: $validated['date'],
            actualIn: $validated['actual_in'] ?? null,
            actualOut: $validated['actual_out'] ?? null,
            reason: trim($validated['reason']),
            confirmOverrideLeave: (bool) ($validated['confirm_override_leave'] ?? false),
            existingAttendanceId: null,
        );
    }

    /**
     * Edit jam presensi untuk record tertentu yang sudah ada.
     * Route: PATCH /api/admin/attendances/{attendance}
     */
    public function update(Request $request, Attendance $attendance): JsonResponse
    {
        Gate::authorize('hr');

        $validated = $request->validate([
            'actual_in' => ['nullable', 'date_format:H:i'],
            'actual_out' => ['nullable', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:500'],
            'confirm_override_leave' => ['nullable', 'boolean'],
        ]);

        return $this->applyAdjustment(
            editorId: (int) $request->user()->id,
            employeeId: (int) $attendance->employee_id,
            date: $attendance->attendance_date->format('Y-m-d'),
            actualIn: $validated['actual_in'] ?? null,
            actualOut: $validated['actual_out'] ?? null,
            reason: trim($validated['reason']),
            confirmOverrideLeave: (bool) ($validated['confirm_override_leave'] ?? false),
            existingAttendanceId: (int) $attendance->id,
        );
    }

    /**
     * Ambil seluruh riwayat koreksi untuk 1 record presensi.
     * Route: GET /api/admin/attendances/{attendance}/adjustments
     */
    public function history(Attendance $attendance): JsonResponse
    {
        Gate::authorize('hr');

        $logs = AttendanceAdjustment::query()
            ->with('editor:id,name')
            ->where('attendance_id', $attendance->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (AttendanceAdjustment $log) => [
                'id' => $log->id,
                'editedBy' => $log->edited_by,
                'editorName' => $log->editor?->name,
                'oldActualIn' => $log->old_actual_in ? substr($log->old_actual_in, 0, 5) : null,
                'newActualIn' => $log->new_actual_in ? substr($log->new_actual_in, 0, 5) : null,
                'oldActualOut' => $log->old_actual_out ? substr($log->old_actual_out, 0, 5) : null,
                'newActualOut' => $log->new_actual_out ? substr($log->new_actual_out, 0, 5) : null,
                'oldRemark' => $log->old_remark,
                'newRemark' => $log->new_remark,
                'reason' => $log->reason,
                'createdAt' => $log->created_at?->toISOString(),
            ]);

        return response()->json(['data' => $logs]);
    }

    /**
     * Hapus (soft delete) satu record presensi beserta alasan audit HR.
     * Route: DELETE /api/admin/attendances/{attendance}
     */
    public function destroy(Request $request, Attendance $attendance): JsonResponse
    {
        Gate::authorize('hr');

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);

        $reason = trim($validated['reason']);
        if ($reason === '') {
            throw ValidationException::withMessages([
                'reason' => ['Alasan penghapusan wajib diisi.'],
            ]);
        }

        DB::transaction(function () use ($request, $attendance, $reason) {
            $locked = Attendance::query()->lockForUpdate()->findOrFail($attendance->id);

            $locked->forceFill([
                'deleted_by' => (int) $request->user()->id,
                'delete_reason' => $reason,
            ])->save();

            $locked->delete();
        });

        return response()->json([
            'message' => 'Data presensi berhasil dihapus dan tercatat pada log audit.',
        ]);
    }

    private function applyAdjustment(
        int $editorId,
        int $employeeId,
        string $date,
        ?string $actualIn,
        ?string $actualOut,
        string $reason,
        bool $confirmOverrideLeave,
        ?int $existingAttendanceId,
    ): JsonResponse {
        if ($reason === '') {
            throw ValidationException::withMessages([
                'reason' => ['Alasan koreksi wajib diisi.'],
            ]);
        }

        $newIn = $this->calculatorService->normalizeTime($actualIn);
        $newOut = $this->calculatorService->normalizeTime($actualOut);

        $attendanceId = DB::transaction(function () use (
            $editorId,
            $employeeId,
            $date,
            $newIn,
            $newOut,
            $reason,
            $confirmOverrideLeave,
            $existingAttendanceId,
        ) {
            $employee = Employee::with('shift')->findOrFail($employeeId);

            $attendance = $existingAttendanceId
                ? Attendance::with('shift')->lockForUpdate()->findOrFail($existingAttendanceId)
                : Attendance::with('shift')
                    ->where('employee_id', $employee->id)
                    ->whereDate('attendance_date', $date)
                    ->lockForUpdate()
                    ->first();

            // Gunakan shift historis pada record bila ada; fallback ke shift karyawan saat ini
            $shift = $attendance?->shift ?? $employee->shift;

            if (!$shift) {
                throw ValidationException::withMessages([
                    'employee_id' => ['Jadwal shift karyawan belum diatur.'],
                ]);
            }

            if (!$this->calculatorService->isValidRange($shift->shift_in, $shift->shift_out, $newIn, $newOut)) {
                throw ValidationException::withMessages([
                    'actual_out' => ['Jam Clock Out tidak boleh lebih awal dari jam Clock In.'],
                ]);
            }

            if ($attendance && $attendance->isLeave() && !$confirmOverrideLeave) {
                throw ValidationException::withMessages([
                    'confirm_override_leave' => [
                        "Tanggal ini berstatus {$attendance->remark}. Konfirmasi terlebih dahulu sebelum mengubahnya.",
                    ],
                ]);
            }

            $oldIn = $attendance ? $this->calculatorService->normalizeTime($attendance->actual_in) : null;
            $oldOut = $attendance ? $this->calculatorService->normalizeTime($attendance->actual_out) : null;
            $oldRemark = $attendance?->remark ?? 'Absent';

            if ($attendance && !$attendance->isLeave() && $oldIn === $newIn && $oldOut === $newOut) {
                throw ValidationException::withMessages([
                    'actual_in' => ['Tidak ada perubahan jam presensi dari data sebelumnya.'],
                ]);
            }

            $isNew = !$attendance;
            $isNoClockIn = $newIn === null && $newOut !== null;
            $isNoClockOut = $newIn !== null && $newOut === null;
            $overtimeMinutes = (int) ($attendance?->overtime_minutes ?? 0);

            $metrics = $this->calculatorService->calculate(
                $shift->shift_in,
                $shift->shift_out,
                $newIn,
                $newOut,
                (int) $shift->schedule_minutes,
                $overtimeMinutes,
                $isNoClockIn,
                $isNoClockOut
            );

            if ($isNew) {
                $attendance = new Attendance();
                $attendance->employee_id = $employee->id;
                $attendance->shift_id = $shift->id;
                $attendance->attendance_date = $date;
            }

            // Hanya perbarui jam & metrik; koordinat GPS dan lembur yang sudah disetujui tetap utuh
            $attendance->fill([
                'actual_in' => $newIn,
                'actual_out' => $newOut,
                ...$metrics,
            ]);
            $attendance->save();

            // Jika baris baru dibuat dari tanggal Absent, sinkronkan lembur Approved pada tanggal tersebut
            if ($isNew) {
                $attendance->syncOvertime();
                $attendance->refresh();
            }

            AttendanceAdjustment::create([
                'attendance_id' => $attendance->id,
                'edited_by' => $editorId,
                'old_actual_in' => $oldIn,
                'new_actual_in' => $newIn,
                'old_actual_out' => $oldOut,
                'new_actual_out' => $newOut,
                'old_remark' => $oldRemark,
                'new_remark' => $attendance->remark,
                'reason' => $reason,
                'created_at' => now(),
            ]);

            return $attendance->id;
        });

        $freshAttendance = Attendance::with(['employee.user', 'shift', 'latestAdjustment.editor:id,name'])
            ->withCount('adjustments')
            ->findOrFail($attendanceId);

        return response()->json([
            'message' => 'Jam presensi berhasil dikoreksi dan dicatat pada riwayat audit.',
            'data' => new AttendanceReportResource($freshAttendance),
        ]);
    }
}