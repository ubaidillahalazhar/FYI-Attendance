<?php

namespace App\Services;

use Carbon\Carbon;

class AttendanceCalculatorService
{
    public function calculate(
        string $shiftIn,
        string $shiftOut,
        ?string $actualIn,
        ?string $actualOut,
        int $scheduleMinutes = 540,
        int $overtimeMinutes = 0,
        bool $isNoClockIn = false,
        bool $isNoClockOut = false
    ): array {
        $baseDate = '2026-01-01 ';
        $normShiftIn = $this->normalizeTime($shiftIn) ?? '00:00:00';
        $normShiftOut = $this->normalizeTime($shiftOut) ?? '00:00:00';
        $normIn = $this->normalizeTime($actualIn);
        $normOut = $this->normalizeTime($actualOut);

        $sIn = Carbon::parse($baseDate . $normShiftIn);
        $sOut = Carbon::parse($baseDate . $normShiftOut);
        $isOvernight = $sOut->lessThanOrEqualTo($sIn);

        if ($isOvernight) {
            $sOut->addDay();
        }

        $aIn = $normIn !== null ? Carbon::parse($baseDate . $normIn) : null;
        $aOut = $normOut !== null ? Carbon::parse($baseDate . $normOut) : null;

        if ($isOvernight) {
            // Jika masuk lewat tengah malam (sebelum jam selesai shift)
            if ($aIn && $aIn->lessThan(Carbon::parse($baseDate . $normShiftOut))) {
                $aIn->addDay();
            }

            // Jika pulang lewat tengah malam (relatif terhadap jam masuk)
            if ($aOut && $aOut->lessThan($aIn ?? $sIn)) {
                $aOut->addDay();
            }
        }

        $flagNoClockIn = !$aIn && $isNoClockIn;
        $flagNoClockOut = !$aOut && $isNoClockOut;

        // Pakai selisih timestamp detik agar aman dari perbedaan float/sign Carbon 2 vs 3
        $minuteIn = $aIn
            ? intdiv($aIn->getTimestamp() - $sIn->getTimestamp(), 60)
            : 0;

        $isEarlyOut = false;
        $earlyOutMinutes = 0;
        $minuteOut = 0;

        if ($aOut) {
            $diffOutSeconds = $aOut->getTimestamp() - $sOut->getTimestamp();
            if ($diffOutSeconds < 0) {
                $isEarlyOut = true;
                $earlyOutMinutes = (int) ceil(abs($diffOutSeconds) / 60);
                $minuteOut = -$earlyOutMinutes;
            } else {
                $minuteOut = intdiv($diffOutSeconds, 60);
            }
        }

        $actualWorkingMinute = ($aIn && $aOut)
            ? max(0, intdiv($aOut->getTimestamp() - $aIn->getTimestamp(), 60))
            : 0;

        $remark = 'Present';
        if (!$aIn && !$aOut) {
            $remark = 'Absent';
        } elseif (!$aIn && $aOut) {
            $remark = 'No Clock In';
        } elseif ($minuteIn > 0 && $overtimeMinutes > 0) {
            $remark = 'Late & Overtime';
        } elseif ($minuteIn > 0) {
            $remark = 'Late';
        } elseif ($overtimeMinutes > 0) {
            $remark = 'Overtime';
        } elseif ($isEarlyOut) {
            $remark = 'Early Out';
        } elseif (!$aOut) {
            $remark = $flagNoClockOut ? 'No Clock Out' : 'Working';
        }

        return [
            'minute_in' => $minuteIn,
            'minute_out' => $minuteOut,
            'actual_working_minute' => $actualWorkingMinute,
            'shift_schedule_minute' => $scheduleMinutes,
            'is_early_out' => $isEarlyOut,
            'early_out_minutes' => $earlyOutMinutes,
            'is_no_clock_in' => $flagNoClockIn,
            'is_no_clock_out' => $flagNoClockOut,
            'remark' => $remark,
        ];
    }

    public function normalizeTime(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }

        // Tangani format H:i, HH:mm:ss, dan Y-m-d H:i:s secara langsung
        if (preg_match('/^(?:\d{4}-\d{2}-\d{2}\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/', $trimmed, $m)) {
            return sprintf('%02d:%02d:%02d', (int) $m[1], (int) $m[2], (int) ($m[3] ?? 0));
        }

        return Carbon::parse($trimmed)->format('H:i:s');
    }

    public function isValidRange(
        string $shiftIn,
        string $shiftOut,
        ?string $actualIn,
        ?string $actualOut
    ): bool {
        $normIn = $this->normalizeTime($actualIn);
        $normOut = $this->normalizeTime($actualOut);

        if ($normIn === null || $normOut === null) {
            return true;
        }

        $baseDate = '2026-01-01 ';
        $normShiftIn = $this->normalizeTime($shiftIn) ?? '00:00:00';
        $normShiftOut = $this->normalizeTime($shiftOut) ?? '00:00:00';

        $shiftStart = Carbon::parse($baseDate . $normShiftIn);
        $shiftEnd = Carbon::parse($baseDate . $normShiftOut);
        $isOvernight = $shiftEnd->lessThanOrEqualTo($shiftStart);

        // Shift normal tidak boleh actual_out < actual_in
        if (!$isOvernight) {
            return Carbon::parse($baseDate . $normOut)
                ->greaterThanOrEqualTo(Carbon::parse($baseDate . $normIn));
        }

        return true;
    }
}