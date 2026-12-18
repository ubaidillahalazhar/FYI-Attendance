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
        $sIn = Carbon::parse($baseDate . $shiftIn);
        $sOut = Carbon::parse($baseDate . $shiftOut);
        $isOvernight = $sOut->lessThanOrEqualTo($sIn);

        if ($isOvernight) {
            $sOut->addDay();
        }

        $aIn = $actualIn ? Carbon::parse($baseDate . $actualIn) : null;
        $aOut = $actualOut ? Carbon::parse($baseDate . $actualOut) : null;

        if ($isOvernight) {
            // Jika masuk lewat tengah malam (sebelum jam selesai shift)
            if ($aIn && $aIn->lessThan(Carbon::parse($baseDate . $shiftOut))) {
                $aIn->addDay();
            }

            // Jika pulang lewat tengah malam (relatif terhadap jam masuk)
            if ($aOut && $aOut->lessThan($aIn ?? $sIn)) {
                $aOut->addDay();
            }
        }

        $flagNoClockIn = !$aIn && $isNoClockIn;
        $flagNoClockOut = !$aOut && $isNoClockOut;

        $minuteIn = $aIn ? (int) $sIn->diffInMinutes($aIn, false) : 0;

        $isEarlyOut = false;
        $earlyOutMinutes = 0;
        $minuteOut = 0;

        if ($aOut) {
            if ($aOut->lessThan($sOut)) {
                $isEarlyOut = true;
                $earlyOutMinutes = (int) ceil(abs($aOut->diffInSeconds($sOut)) / 60);
                $minuteOut = -$earlyOutMinutes;
            } else {
                $minuteOut = (int) $sOut->diffInMinutes($aOut, false);
            }
        }

        $actualWorkingMinute = ($aIn && $aOut) ? max(0, (int) $aIn->diffInMinutes($aOut, false)) : 0;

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
}