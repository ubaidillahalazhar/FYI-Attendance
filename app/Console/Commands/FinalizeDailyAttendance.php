<?php

namespace App\Console\Commands;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Services\AttendanceCalculatorService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class FinalizeDailyAttendance extends Command
{
    protected $signature = 'attendance:finalize-daily
                            {--date= : Tanggal target (YYYY-MM-DD)}
                            {--include-before-created : Jangan lewati tanggal sebelum created_at peserta (untuk backfill data seed)}';

    protected $description = 'Tandai peserta aktif sebagai Absent (bolos) atau No Clock In/Out setelah shift berakhir (Sabtu-Minggu dilewati).';

    public function handle(AttendanceCalculatorService $calculator): int
    {
        $tz = 'Asia/Jakarta';
        $now = Carbon::now($tz);

        if ($dateOption = $this->option('date')) {
            $targetDate = Carbon::createFromFormat('Y-m-d', $dateOption, $tz);
            if (!$targetDate || $targetDate->format('Y-m-d') !== $dateOption) {
                $this->error("Format --date tidak valid: '{$dateOption}'. Gunakan format YYYY-MM-DD.");
                return self::FAILURE;
            }
            $targetDate = $targetDate->startOfDay();
        } else {
            $targetDate = Carbon::today($tz);
        }

        if ($targetDate->isWeekend()) {
            $this->info("Dilewati: {$targetDate->toDateString()} adalah akhir pekan (Sabtu/Minggu).");
            return self::SUCCESS;
        }

        $dateStr = $targetDate->toDateString();
        $includeBeforeCreated = (bool) $this->option('include-before-created');

        $employees = Employee::with('shift')
            ->where('is_active', true)
            ->get();

        $absentCreated = 0;
        $absentUpdated = 0;
        $noClockOutUpdated = 0;
        $noClockInUpdated = 0;
        $skippedOngoing = 0;
        $skippedBeforeCreated = 0;
        $skippedLeave = 0;

        foreach ($employees as $employee) {
            if (
                !$includeBeforeCreated &&
                $employee->created_at &&
                $employee->created_at->copy()->timezone($tz)->startOfDay()->gt($targetDate)
            ) {
                $skippedBeforeCreated++;
                continue;
            }

            $attendance = Attendance::with('shift')
                ->where('employee_id', $employee->id)
                ->whereDate('attendance_date', $dateStr)
                ->first();

            $shift = $attendance?->shift ?? $employee->shift;
            if (!$shift) {
                continue;
            }

            $shiftIn = Carbon::parse("{$dateStr} {$shift->shift_in}", $tz);
            $shiftOut = Carbon::parse("{$dateStr} {$shift->shift_out}", $tz);
            if ($shiftOut->lte($shiftIn)) {
                $shiftOut->addDay();
            }

            // Jangan finalisasi jika shift (termasuk shift malam) belum selesai
            if ($shiftOut->gt($now)) {
                $skippedOngoing++;
                continue;
            }

            $scheduleMinutes = (int) ($shift->schedule_minutes ?: $shiftIn->diffInMinutes($shiftOut));

            // 1. Tidak Clock In & tidak Clock Out -> cek Izin/Sakit/Cuti Approved terlebih dulu
            if (!$attendance) {
                $approvedLeave = LeaveRequest::where('employee_id', $employee->id)
                    ->where('status', 'Approved')
                    ->whereDate('start_date', '<=', $dateStr)
                    ->whereDate('end_date', '>=', $dateStr)
                    ->first();

                if ($approvedLeave) {
                    Attendance::create([
                        'employee_id' => $employee->id,
                        'shift_id' => $shift->id,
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
                        'remark' => $approvedLeave->leave_type,
                    ]);
                    $skippedLeave++;
                    continue;
                }

                $metrics = $calculator->calculate(
                    $shift->shift_in,
                    $shift->shift_out,
                    null,
                    null,
                    $scheduleMinutes,
                    0,
                    true,
                    true
                );

                Attendance::create([
                    'employee_id' => $employee->id,
                    'shift_id' => $shift->id,
                    'attendance_date' => $dateStr,
                    'actual_in' => null,
                    'actual_out' => null,
                    ...$metrics,
                ]);
                $absentCreated++;
                continue;
            }

            // 2. Baris ada tetapi keduanya kosong -> lindungi Izin/Sakit/Cuti, selain status kosong/Absent/Working/Present
            if (!$attendance->actual_in && !$attendance->actual_out) {
                if ($attendance->isLeave()) {
                    $skippedLeave++;
                    continue;
                }

                $canOverwrite = in_array($attendance->remark, ['Absent', 'Working', 'Present', '', null], true);
                if (!$canOverwrite) {
                    continue;
                }

                // Pulihkan jika ternyata tanggal ini memiliki pengajuan izin Approved
                $approvedLeave = LeaveRequest::where('employee_id', $employee->id)
                    ->where('status', 'Approved')
                    ->whereDate('start_date', '<=', $dateStr)
                    ->whereDate('end_date', '>=', $dateStr)
                    ->first();

                if ($approvedLeave) {
                    $attendance->update([
                        'minute_in' => 0,
                        'minute_out' => 0,
                        'actual_working_minute' => 0,
                        'is_early_out' => false,
                        'early_out_minutes' => 0,
                        'is_no_clock_in' => false,
                        'is_no_clock_out' => false,
                        'remark' => $approvedLeave->leave_type,
                    ]);
                    $skippedLeave++;
                    continue;
                }

                if ($attendance->remark === 'Absent' && $attendance->is_no_clock_in && $attendance->is_no_clock_out) {
                    continue;
                }

                $metrics = $calculator->calculate(
                    $shift->shift_in,
                    $shift->shift_out,
                    null,
                    null,
                    $scheduleMinutes,
                    (int) $attendance->overtime_minutes,
                    true,
                    true
                );

                $attendance->update($metrics);
                $absentUpdated++;
                continue;
            }

            // 3. Hadir (Clock In ada), tapi tidak Clock Out -> No Clock Out (tanpa Early Out)
            if ($attendance->actual_in && !$attendance->actual_out) {
                if ($attendance->is_no_clock_out && !$attendance->is_no_clock_in && !$attendance->is_early_out) {
                    continue;
                }

                $metrics = $calculator->calculate(
                    $shift->shift_in,
                    $shift->shift_out,
                    $attendance->actual_in,
                    null,
                    $scheduleMinutes,
                    (int) $attendance->overtime_minutes,
                    false,
                    true
                );

                $attendance->update($metrics);
                $noClockOutUpdated++;
                continue;
            }

            // 4. Clock Out ada, tapi tidak Clock In -> No Clock In
            if (!$attendance->actual_in && $attendance->actual_out) {
                if ($attendance->is_no_clock_in && !$attendance->is_no_clock_out && $attendance->remark === 'No Clock In') {
                    continue;
                }

                $metrics = $calculator->calculate(
                    $shift->shift_in,
                    $shift->shift_out,
                    null,
                    $attendance->actual_out,
                    $scheduleMinutes,
                    (int) $attendance->overtime_minutes,
                    true,
                    false
                );

                $attendance->update($metrics);
                $noClockInUpdated++;
            }
        }

        $this->info(
            "Selesai {$dateStr}: AbsentBaru={$absentCreated}, AbsentUpdate={$absentUpdated}, " .
            "NoClockOut={$noClockOutUpdated}, NoClockIn={$noClockInUpdated}, " .
            "DilindungiIzin={$skippedLeave}, DilewatiOngoing={$skippedOngoing}, DilewatiBeforeCreated={$skippedBeforeCreated}."
        );

        return self::SUCCESS;
    }
}