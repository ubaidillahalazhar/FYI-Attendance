<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\LeaveRequest;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeaveRequestController extends Controller
{
    public const TYPES = ['Izin', 'Sakit', 'Cuti'];

    /**
     * Daftar semua pengajuan izin untuk HR (filter opsional: employee_id, status, leave_type, month, search).
     */
    public function index(Request $request): JsonResponse
    {
        $query = LeaveRequest::with(['employee', 'reviewer:id,name,email'])
            ->orderByDesc('start_date')
            ->orderByDesc('id');

        if ($employeeId = $request->integer('employee_id')) {
            $query->where('employee_id', $employeeId);
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        if ($leaveType = $request->string('leave_type')->trim()->toString()) {
            $query->where('leave_type', $leaveType);
        }

        if ($search = $request->string('search')->trim()->toString()) {
            $query->whereHas('employee', function ($q) use ($search) {
                $q->where('name', 'ILIKE', "%{$search}%")
                  ->orWhere('employee_no', 'ILIKE', "%{$search}%");
            });
        }

        if ($month = $request->string('month')->trim()->toString()) {
            if (preg_match('/^\d{4}-\d{2}$/', $month)) {
                $monthStart = Carbon::createFromFormat('!Y-m', $month)->startOfMonth()->toDateString();
                $monthEnd = Carbon::createFromFormat('!Y-m', $month)->endOfMonth()->toDateString();
                $query->whereDate('start_date', '<=', $monthEnd)
                      ->whereDate('end_date', '>=', $monthStart);
            }
        }

        return response()->json(['data' => $query->get()]);
    }

    /**
     * Riwayat pengajuan izin milik peserta yang sedang login.
     */
    public function mine(Request $request): JsonResponse
    {
        $employee = $request->user()->employee;

        if (!$employee) {
            return response()->json(['message' => 'Data karyawan tidak ditemukan.'], 404);
        }

        return response()->json([
            'data' => $employee->leaveRequests()
                ->with('reviewer:id,name,email')
                ->orderByDesc('start_date')
                ->orderByDesc('id')
                ->limit(50)
                ->get(),
        ]);
    }

    /**
     * Submit pengajuan izin baru (semua peserta aktif termasuk Magang).
     */
    public function store(Request $request): JsonResponse
    {
        $employee = $request->user()->employee;

        if (!$employee) {
            return response()->json(['message' => 'Data karyawan tidak ditemukan.'], 404);
        }

        $validated = $request->validate([
            'leave_type' => ['required', 'in:Izin,Sakit,Cuti'],
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'max:1000'],
            // Ubah 'nullable' -> 'required_if:leave_type,Sakit' jika surat dokter wajib untuk Sakit
            'attachment' => ['nullable', 'file', 'mimes:jpg,jpeg,png,pdf', 'max:500'],
        ], [
            'leave_type.in' => 'Jenis izin harus Izin, Sakit, atau Cuti.',
            'end_date.after_or_equal' => 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
            'attachment.mimes' => 'File bukti harus berformat JPG, PNG, atau PDF.',
            'attachment.max' => 'Ukuran file bukti maksimal 500 KB.',
        ]);

        $start = Carbon::createFromFormat('!Y-m-d', $validated['start_date'])->startOfDay();
        $end = Carbon::createFromFormat('!Y-m-d', $validated['end_date'])->startOfDay();

        if ($start->diffInDays($end) > 60) {
            return response()->json([
                'message' => 'Rentang pengajuan izin maksimal 60 hari kalender per pengajuan.',
            ], 422);
        }

        $workdays = $this->extractWorkdays($start, $end);
        if (empty($workdays)) {
            return response()->json([
                'message' => 'Rentang tanggal harus mencakup minimal 1 hari kerja (Senin–Jumat).',
            ], 422);
        }

        $hasOverlap = LeaveRequest::where('employee_id', $employee->id)
            ->whereIn('status', ['Pending', 'Approved'])
            ->whereDate('start_date', '<=', $validated['end_date'])
            ->whereDate('end_date', '>=', $validated['start_date'])
            ->exists();

        if ($hasOverlap) {
            return response()->json([
                'message' => 'Rentang tanggal bertabrakan dengan pengajuan izin lain yang masih Pending atau sudah Approved.',
            ], 422);
        }

        $attachmentPath = null;
        $attachmentName = null;
        $attachmentMime = null;

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension());
            $storedName = Str::uuid()->toString() . ($ext ? ".{$ext}" : '');
            $attachmentPath = $file->storeAs('leave-attachments', $storedName, 'local');
            $attachmentName = Str::limit(basename($file->getClientOriginalName()), 255, '');
            $attachmentMime = $file->getMimeType();
        }

        try {
            $leaveRequest = LeaveRequest::create([
                'employee_id' => $employee->id,
                'leave_type' => $validated['leave_type'],
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'total_days' => count($workdays),
                'reason' => trim($validated['reason']),
                'attachment_path' => $attachmentPath,
                'attachment_name' => $attachmentName,
                'attachment_mime' => $attachmentMime,
                'status' => 'Pending',
            ]);
        } catch (\Throwable $e) {
            if ($attachmentPath) {
                Storage::disk('local')->delete($attachmentPath);
            }
            throw $e;
        }

        return response()->json([
            'message' => 'Pengajuan izin berhasil dikirim, menunggu persetujuan HR.',
            'data' => $leaveRequest->load('employee'),
        ], 201);
    }

    /**
     * Approval / Reject oleh HR + sinkronisasi otomatis ke tabel attendances.
     */
    public function updateStatus(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:Pending,Approved,Rejected'],
            'admin_note' => ['nullable', 'string', 'max:500'],
        ]);

        $newStatus = $validated['status'];
        $previousStatus = $leaveRequest->status;
        $employee = $leaveRequest->employee()->with('shift')->first();

        if ($newStatus === 'Approved' && (!$employee || !$employee->shift_id)) {
            return response()->json([
                'message' => 'Karyawan belum memiliki shift aktif sehingga izin tidak dapat disetujui.',
            ], 422);
        }

        $skippedDates = [];

        DB::transaction(function () use ($request, $leaveRequest, $employee, $validated, $newStatus, $previousStatus, &$skippedDates) {
            $leaveRequest->update([
                'status' => $newStatus,
                'admin_note' => array_key_exists('admin_note', $validated)
                    ? ($validated['admin_note'] !== null ? trim($validated['admin_note']) : null)
                    : $leaveRequest->admin_note,
                'reviewed_by' => $newStatus === 'Pending' ? null : $request->user()->id,
                'reviewed_at' => $newStatus === 'Pending' ? null : now(),
            ]);

            $workdays = $this->extractWorkdays(
                Carbon::createFromFormat('!Y-m-d', $leaveRequest->start_date->format('Y-m-d'))->startOfDay(),
                Carbon::createFromFormat('!Y-m-d', $leaveRequest->end_date->format('Y-m-d'))->startOfDay()
            );

            if ($newStatus === 'Approved') {
                $skippedDates = $this->syncApprovedLeave($leaveRequest, $employee->shift_id, $employee->shift?->schedule_minutes ?? 540, $workdays);
            } elseif ($previousStatus === 'Approved') {
                $this->revertApprovedLeave($leaveRequest, $workdays);
            }
        });

        $message = "Pengajuan izin ditandai sebagai {$newStatus}.";
        if (!empty($skippedDates)) {
            $message .= ' Beberapa tanggal dilewati karena sudah ada absensi masuk/pulang: ' . implode(', ', $skippedDates) . '.';
        }

        return response()->json([
            'message' => $message,
            'skipped_dates' => $skippedDates,
            'data' => $leaveRequest->fresh(['employee', 'reviewer:id,name,email']),
        ]);
    }

    /**
     * Preview / download file bukti dari disk privat (hanya pemilik atau HR).
     */
    public function attachment(Request $request, LeaveRequest $leaveRequest): StreamedResponse|JsonResponse
    {
        $user = $request->user();
        $isOwner = $user->employee_id && (int) $user->employee_id === (int) $leaveRequest->employee_id;

        if (!$user->can('hr') && !$isOwner) {
            return response()->json(['message' => 'Tidak memiliki akses ke lampiran ini.'], 403);
        }

        /** @var FilesystemAdapter $disk */
        $disk = Storage::disk('local');

        if (!$leaveRequest->attachment_path || !$disk->exists($leaveRequest->attachment_path)) {
            return response()->json(['message' => 'File bukti tidak ditemukan.'], 404);
        }

        $safeName = preg_replace(
            '/[^\w.\- ]+/u',
            '_',
            $leaveRequest->attachment_name ?: basename($leaveRequest->attachment_path)
        );
        $safeName = trim((string) $safeName) ?: 'lampiran-izin';

        $headers = [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ];

        if ($request->boolean('download')) {
            return $disk->download($leaveRequest->attachment_path, $safeName, $headers);
        }

        return $disk->response($leaveRequest->attachment_path, $safeName, $headers);
    }

    /**
     * @return array<int, string>
     */
    private function extractWorkdays(Carbon $start, Carbon $end): array
    {
        $workdays = [];
        foreach (CarbonPeriod::create($start, $end) as $date) {
            if (!$date->isWeekend()) {
                $workdays[] = $date->toDateString();
            }
        }

        return $workdays;
    }

    /**
     * @param  array<int, string>  $workdays
     * @return array<int, string>
     */
    private function syncApprovedLeave(LeaveRequest $leaveRequest, int $shiftId, int $scheduleMinutes, array $workdays): array
    {
        $skippedDates = [];

        foreach ($workdays as $dateStr) {
            $existing = Attendance::where('employee_id', $leaveRequest->employee_id)
                ->whereDate('attendance_date', $dateStr)
                ->first();

            if ($existing && ($existing->actual_in || $existing->actual_out)) {
                $skippedDates[] = $dateStr;
                continue;
            }

            if ($existing) {
                $existing->update([
                    'minute_in' => 0,
                    'minute_out' => 0,
                    'actual_working_minute' => 0,
                    'is_early_out' => false,
                    'early_out_minutes' => 0,
                    'is_no_clock_in' => false,
                    'is_no_clock_out' => false,
                    'remark' => $leaveRequest->leave_type,
                ]);
            } else {
                Attendance::create([
                    'employee_id' => $leaveRequest->employee_id,
                    'shift_id' => $shiftId,
                    'attendance_date' => $dateStr,
                    'actual_in' => null,
                    'actual_out' => null,
                    'minute_in' => 0,
                    'minute_out' => 0,
                    'actual_working_minute' => 0,
                    'shift_schedule_minute' => $scheduleMinutes,
                    'is_early_out' => false,
                    'early_out_minutes' => 0,
                    'is_no_clock_in' => false,
                    'is_no_clock_out' => false,
                    'remark' => $leaveRequest->leave_type,
                ]);
            }
        }

        return $skippedDates;
    }

    /**
     * @param  array<int, string>  $workdays
     */
    private function revertApprovedLeave(LeaveRequest $leaveRequest, array $workdays): void
    {
        $today = now()->toDateString();

        foreach ($workdays as $dateStr) {
            $existing = Attendance::where('employee_id', $leaveRequest->employee_id)
                ->whereDate('attendance_date', $dateStr)
                ->first();

            if (!$existing || $existing->actual_in || $existing->actual_out) {
                continue;
            }

            if ($existing->remark !== $leaveRequest->leave_type) {
                continue;
            }

            $coveredByOtherLeave = LeaveRequest::where('id', '!=', $leaveRequest->id)
                ->where('employee_id', $leaveRequest->employee_id)
                ->where('status', 'Approved')
                ->whereDate('start_date', '<=', $dateStr)
                ->whereDate('end_date', '>=', $dateStr)
                ->exists();

            if ($coveredByOtherLeave) {
                continue;
            }

            if ($dateStr >= $today) {
                $existing->delete();
            } else {
                $existing->update([
                    'minute_in' => 0,
                    'minute_out' => 0,
                    'actual_working_minute' => 0,
                    'is_early_out' => false,
                    'early_out_minutes' => 0,
                    'is_no_clock_in' => false,
                    'is_no_clock_out' => false,
                    'remark' => 'Absent',
                ]);
            }
        }
    }
}