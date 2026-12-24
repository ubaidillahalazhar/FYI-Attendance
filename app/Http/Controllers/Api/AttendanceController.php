<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AttendanceReportResource;
use App\Models\Attendance;
use App\Models\Employee;
use App\Services\AttendanceCalculatorService;
use App\Services\GeofenceService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttendanceController extends Controller
{
    public function __construct(
        private readonly GeofenceService $geofenceService, // Dipertahankan hingga logika multi-zona dipindah ke GeofenceService
        private readonly AttendanceCalculatorService $calculatorService
    ) {}

    /**
     * Admin Report with PostgreSQL ILIKE search + employment_type + date-range filters.
     */
    public function adminReport(Request $request): JsonResponse
    {
        $filters = $this->validateReportFilters($request);

        $query = Attendance::with(['employee.user', 'shift', 'latestAdjustment.editor:id,name'])
            ->withCount('adjustments')
            ->orderByDesc('attendance_date')
            ->orderBy('employee_id');

        $this->applyReportFilters($query, $filters);

        $records = $query->get();

        return response()->json([
            'data' => AttendanceReportResource::collection($records),
        ]);
    }

    /**
     * 1-Month Attendance History for a single employee (Side-Drawer & Employee Modal).
     */
    public function employeeMonthlyHistory(Request $request, Employee $employee): JsonResponse
    {
        $query = $employee->attendances()
            ->with(['employee.user', 'shift', 'latestAdjustment.editor:id,name'])
            ->withCount('adjustments')
            ->orderByDesc('attendance_date');

        if ($month = $request->string('month')->trim()->toString()) {
            $start = Carbon::createFromFormat('Y-m', $month)->startOfMonth()->toDateString();
            $end = Carbon::createFromFormat('Y-m', $month)->endOfMonth()->toDateString();
            $query->whereBetween('attendance_date', [$start, $end]);
        } else {
            $query->where('attendance_date', '>=', now()->subDays(30)->toDateString());
        }

        return response()->json([
            'data' => AttendanceReportResource::collection($query->get()),
        ]);
    }

    public function myHistory(Request $request): JsonResponse
    {
        return $this->employeeMonthlyHistory($request, $request->user()->employee);
    }

    /**
     * Clock In with Multi-Zone Geofencing Radius Validation.
     */
    public function clockIn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $employee = $request->user()->employee?->load('shift');
        if (!$employee) {
            return response()->json([
                'message' => 'Akun ini tidak terhubung dengan data karyawan.',
            ], 422);
        }

        $geo = $this->validateEmployeeGeofence(
            $employee,
            (float) $validated['latitude'],
            (float) $validated['longitude']
        );

        if (!$geo['has_zones']) {
            return response()->json([
                'message' => "Belum ada zona absensi aktif untuk tipe karyawan {$employee->employment_type}. Hubungi HR.",
                'geofence' => $geo,
            ], 422);
        }

        if (!$geo['is_valid']) {
            return response()->json([
                'message' => "Outside allowed geofence radius. Nearest location: {$geo['zone_name']} ({$geo['distance_meters']}m > {$geo['allowed_radius']}m).",
                'geofence' => $geo,
            ], 422);
        }

        $today = now()->toDateString();
        $nowTime = now()->format('H:i:s');

        $existing = Attendance::where('employee_id', $employee->id)
            ->whereDate('attendance_date', $today)
            ->first();

        if ($existing && $existing->actual_in) {
            return response()->json([
                'message' => 'Employee has already clocked in today.',
            ], 409);
        }

        // Cegah clock-in menimpa baris izin/sakit/cuti yang sudah disetujui HR
        if ($existing && in_array($existing->remark, ['Izin', 'Sakit', 'Cuti'], true)) {
            return response()->json([
                'message' => "Anda memiliki {$existing->remark} yang sudah disetujui pada hari ini. Hubungi HR jika perlu membatalkan izin untuk absen masuk.",
            ], 422);
        }

        $metrics = $this->calculatorService->calculate(
            $employee->shift->shift_in,
            $employee->shift->shift_out,
            $nowTime,
            null,
            $employee->shift->schedule_minutes,
            0,
            false,
            false
        );

        $attendance = Attendance::updateOrCreate(
            ['employee_id' => $employee->id, 'attendance_date' => $today],
            [
                'shift_id' => $employee->shift_id,
                'actual_in' => $nowTime,
                'clock_in_lat' => $validated['latitude'],
                'clock_in_lng' => $validated['longitude'],
                'distance_in_meters' => $geo['distance_meters'],
                // Aktifkan jika migrasi kolom clock_in_zone_id & Attendance::$fillable sudah ditambahkan:
                // 'clock_in_zone_id' => $geo['zone_id'],
                ...$metrics,
            ]
        );

        $attendance->load(['employee', 'shift']);
        $attendance->syncOvertime(); // overtime approved before the row existed

        $freshAttendance = Attendance::with(['employee.user', 'shift', 'latestAdjustment.editor:id,name'])
            ->withCount('adjustments')
            ->findOrFail($attendance->id);

        return response()->json([
            'message' => "Clock In recorded successfully at {$geo['zone_name']}.",
            'geofence' => $geo,
            'data' => new AttendanceReportResource($freshAttendance),
        ], 201);
    }

    /**
     * Clock Out with Multi-Zone Geofencing Validation and Working Minute Calculation.
     */
    public function clockOut(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
        ]);

        $employee = $request->user()->employee;
        if (!$employee) {
            return response()->json([
                'message' => 'Akun ini tidak terhubung dengan data karyawan.',
            ], 422);
        }

        $geo = $this->validateEmployeeGeofence(
            $employee,
            (float) $validated['latitude'],
            (float) $validated['longitude']
        );

        if (!$geo['has_zones']) {
            return response()->json([
                'message' => "Belum ada zona absensi aktif untuk tipe karyawan {$employee->employment_type}. Hubungi HR.",
                'geofence' => $geo,
            ], 422);
        }

        if (!$geo['is_valid']) {
            return response()->json([
                'message' => "Outside allowed geofence radius. Nearest location: {$geo['zone_name']} ({$geo['distance_meters']}m > {$geo['allowed_radius']}m).",
                'geofence' => $geo,
            ], 422);
        }

        $today = now()->toDateString();
        $employeeId = $employee->id;

        $attendance = Attendance::with(['employee', 'shift'])
            ->where('employee_id', $employeeId)
            ->whereDate('attendance_date', $today)
            ->first();

        // Antisipasi shift malam: clock in kemarin, clock out hari ini
        if (!$attendance) {
            $attendance = Attendance::with(['employee', 'shift'])
                ->where('employee_id', $employeeId)
                ->whereDate('attendance_date', now()->subDay()->toDateString())
                ->whereNotNull('actual_in')
                ->whereNull('actual_out')
                ->whereHas('shift', fn ($q) => $q->whereColumn('shift_out', '<=', 'shift_in'))
                ->first();
        }

        if (!$attendance || !$attendance->actual_in) {
            return response()->json([
                'message' => 'Cannot clock out before clocking in.',
            ], 422);
        }

        $nowTime = now()->format('H:i:s');

        $metrics = $this->calculatorService->calculate(
            $attendance->shift->shift_in,
            $attendance->shift->shift_out,
            $attendance->actual_in,
            $nowTime,
            $attendance->shift->schedule_minutes,
            $attendance->overtime_minutes,
            (bool) $attendance->is_no_clock_in,
            false
        );

        $attendance->update([
            'actual_out' => $nowTime,
            'clock_out_lat' => $validated['latitude'],
            'clock_out_lng' => $validated['longitude'],
            // Aktifkan jika migrasi kolom clock_out_zone_id & Attendance::$fillable sudah ditambahkan:
            // 'clock_out_zone_id' => $geo['zone_id'],
            ...$metrics,
        ]);

        $freshAttendance = Attendance::with(['employee.user', 'shift', 'latestAdjustment.editor:id,name'])
            ->withCount('adjustments')
            ->findOrFail($attendance->id);

        return response()->json([
            'message' => "Clock Out recorded successfully at {$geo['zone_name']}.",
            'geofence' => $geo,
            'data' => new AttendanceReportResource($freshAttendance),
        ]);
    }

    /**
     * Stream Excel-compatible CSV (UTF-8 BOM) with 22 columns using the same filters as adminReport().
     */
    public function exportCsv(Request $request): StreamedResponse
    {
        $filters = $this->validateReportFilters($request);

        $query = Attendance::with(['employee', 'shift'])
            ->orderByDesc('attendance_date')
            ->orderBy('employee_id');

        $this->applyReportFilters($query, $filters);

        $rows = $query->get();
        $filename = $this->buildExportFilename($filters);

        return response()->streamDownload(function () use ($rows) {
            $handle = fopen('php://output', 'w');
            // UTF-8 BOM for Microsoft Excel compatibility
            fprintf($handle, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($handle, [
                'No.', 'Employee No.', 'Employee Name', 'Date', 'Position',
                'Shift Name', 'Shift In', 'Shift Out', 'Actual In', 'Actual Out',
                'Minute In', 'Minute Out', 'Actual Working Minute', 'Shift Schedule Minute',
                'Remark', 'Early Out (Minute)', 'Potongan Early Out',
                'Overtime Reason', 'Overtime Start', 'Overtime End',
                'Overtime Minute(s)', 'Overtime Hour(s)',
            ]);

            foreach ($rows as $index => $row) {
                $isAbsent = $row->remark === 'Absent';
                $isLeave = in_array($row->remark, ['Izin', 'Sakit', 'Cuti'], true);
                $isNoClockIn = !$isAbsent && !$isLeave && ($row->is_no_clock_in || $row->remark === 'No Clock In');
                $isNoClockOut = !$isAbsent && !$isLeave && ($row->is_no_clock_out || $row->remark === 'No Clock Out');

                fputcsv($handle, [
                    $index + 1,
                    $row->employee->employee_no,
                    $row->employee->name,
                    $row->attendance_date->format('Y-m-d'),
                    $row->employee->position,
                    $row->shift->name,
                    substr($row->shift->shift_in, 0, 5),
                    substr($row->shift->shift_out, 0, 5),
                    $row->actual_in ? substr($row->actual_in, 0, 5) : (($isAbsent || $isNoClockIn) ? 'No Clock In' : '-'),
                    $row->actual_out ? substr($row->actual_out, 0, 5) : (($isAbsent || $isNoClockOut) ? 'No Clock Out' : '-'),
                    ($isAbsent || $isLeave || $isNoClockIn) ? '-' : $row->minute_in,
                    ($isAbsent || $isLeave || $isNoClockOut) ? '-' : $row->minute_out,
                    ($isAbsent || $isLeave) ? '-' : $row->actual_working_minute,
                    $row->shift_schedule_minute,
                    $row->remark,
                    ($isAbsent || $isLeave) ? 0 : (int) $row->early_out_minutes,
                    (!$isAbsent && !$isLeave && $row->is_early_out) ? 'Ya' : 'Tidak',
                    $row->overtime_reason ?: '-',
                    $row->overtime_start ? substr($row->overtime_start, 0, 5) : '-',
                    $row->overtime_end ? substr($row->overtime_end, 0, 5) : '-',
                    $row->overtime_minutes,
                    number_format((float) $row->overtime_hours, 2),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Validate and normalize shared filters for Attendance Report & CSV Export.
     */
    private function validateReportFilters(Request $request): array
    {
        $normalizeString = static function (mixed $value): mixed {
            if (!is_string($value)) {
                return $value === '' ? null : $value;
            }
            $trimmed = trim($value);
            return $trimmed === '' ? null : $trimmed;
        };

        $rawEmployeeId = $request->input('employee_id');
        if (is_string($rawEmployeeId)) {
            $trimmedEmployeeId = trim($rawEmployeeId);
            $rawEmployeeId = $trimmedEmployeeId === '' ? null : $trimmedEmployeeId;
        }

        $input = [
            'employee_id' => $rawEmployeeId,
            'search' => $normalizeString($request->input('search')),
            'employment_type' => $normalizeString($request->input('employment_type')),
            'start_date' => $normalizeString($request->input('start_date')),
            'end_date' => $normalizeString($request->input('end_date')),
        ];

        $validated = validator($input, [
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'search' => ['nullable', 'string', 'max:255'],
            'employment_type' => ['nullable', 'string', 'in:Magang,Outsourcing,Driver'],
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'end_date' => ['nullable', 'date_format:Y-m-d'],
        ], [
            'employee_id.integer' => 'Filter karyawan tidak valid.',
            'employee_id.exists' => 'Data karyawan tidak ditemukan.',
            'employment_type.in' => 'Tipe peserta harus Magang, Outsourcing, atau Driver.',
            'start_date.date_format' => 'Format tanggal mulai harus YYYY-MM-DD.',
            'end_date.date_format' => 'Format tanggal selesai harus YYYY-MM-DD.',
        ])->validate();

        if (
            !empty($validated['start_date'])
            && !empty($validated['end_date'])
            && $validated['end_date'] < $validated['start_date']
        ) {
            throw ValidationException::withMessages([
                'end_date' => ['Tanggal selesai tidak boleh sebelum tanggal mulai.'],
            ]);
        }

        return $validated;
    }

    /**
     * Apply Attendance Report filters identically across JSON report and CSV export.
     */
    private function applyReportFilters(Builder $query, array $filters): void
    {
        if (!empty($filters['employee_id'])) {
            $query->where('employee_id', (int) $filters['employee_id']);
        }

        if (!empty($filters['search']) || !empty($filters['employment_type'])) {
            $query->whereHas('employee', function ($q) use ($filters) {
                if (!empty($filters['search'])) {
                    $search = $filters['search'];
                    $q->where(function ($sub) use ($search) {
                        $sub->where('name', 'ILIKE', "%{$search}%")
                            ->orWhere('employee_no', 'ILIKE', "%{$search}%");
                    });
                }

                if (!empty($filters['employment_type'])) {
                    $q->where('employment_type', $filters['employment_type']);
                }
            });
        }

        if (!empty($filters['start_date'])) {
            $query->whereDate('attendance_date', '>=', $filters['start_date']);
        }

        if (!empty($filters['end_date'])) {
            $query->whereDate('attendance_date', '<=', $filters['end_date']);
        }
    }

    /**
     * Build CSV filename reflecting the active date-range filter.
     */
    private function buildExportFilename(array $filters): string
    {
        $start = $filters['start_date'] ?? null;
        $end = $filters['end_date'] ?? null;

        if ($start && $end) {
            $range = $start === $end ? $start : "{$start}-sd-{$end}";
        } elseif ($start) {
            $range = "dari-{$start}";
        } elseif ($end) {
            $range = "sampai-{$end}";
        } else {
            $range = 'semua-periode';
        }

        return "absensi-report-{$range}-" . now()->format('Ymd-His') . '.csv';
    }

    /**
     * Validate coordinates against all active geofence zones allowed for the employee.
     */
    private function validateEmployeeGeofence(Employee $employee, float $latitude, float $longitude): array
    {
        $zones = $employee->allowedGeofenceZones();
        $zoneGroup = $employee->geofenceGroup();

        if ($zones->isEmpty()) {
            return [
                'is_valid' => false,
                'has_zones' => false,
                'zone_id' => null,
                'zone_code' => null,
                'zone_name' => null,
                'zone_group' => $zoneGroup,
                'distance_meters' => null,
                'allowed_radius' => null,
                'checked_zones' => [],
            ];
        }

        $checkedZones = [];
        $nearestValid = null;
        $nearestOverall = null;

        foreach ($zones as $zone) {
            $rawDistance = $this->haversineDistanceMeters(
                $latitude,
                $longitude,
                (float) $zone->latitude,
                (float) $zone->longitude
            );
            $distanceMeters = (int) round($rawDistance);
            $allowedRadius = (int) $zone->radius_meters;
            $isWithinRadius = $distanceMeters <= $allowedRadius;

            $entry = [
                'id' => $zone->id,
                'code' => $zone->code,
                'name' => $zone->name,
                'zone_group' => $zone->zone_group,
                'latitude' => (float) $zone->latitude,
                'longitude' => (float) $zone->longitude,
                'radius_meters' => $allowedRadius,
                'distance_meters' => $distanceMeters,
                'is_within_radius' => $isWithinRadius,
            ];
            $checkedZones[] = $entry;

            if ($nearestOverall === null || $distanceMeters < $nearestOverall['distance_meters']) {
                $nearestOverall = $entry;
            }

            if ($isWithinRadius && ($nearestValid === null || $distanceMeters < $nearestValid['distance_meters'])) {
                $nearestValid = $entry;
            }
        }

        $selected = $nearestValid ?? $nearestOverall;

        return [
            'is_valid' => $nearestValid !== null,
            'has_zones' => true,
            'zone_id' => $selected['id'],
            'zone_code' => $selected['code'],
            'zone_name' => $selected['name'],
            'zone_group' => $selected['zone_group'],
            'distance_meters' => $selected['distance_meters'],
            'allowed_radius' => $selected['radius_meters'],
            'checked_zones' => $checkedZones,
        ];
    }

    /**
     * Calculate Haversine distance in meters between two GPS coordinates.
     */
    private function haversineDistanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371000.0;
        $latDelta = deg2rad($lat2 - $lat1);
        $lngDelta = deg2rad($lng2 - $lng1);

        $a = sin($latDelta / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($lngDelta / 2) ** 2;
        $a = min(1.0, max(0.0, $a));

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }
}