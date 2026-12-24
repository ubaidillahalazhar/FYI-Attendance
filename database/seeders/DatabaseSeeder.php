<?php

namespace Database\Seeders;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\OvertimeRequest;
use App\Models\Shift;
use App\Models\User;
use App\Services\AttendanceCalculatorService;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(GeofenceZoneSeeder::class);
        $this->call(ShiftSeeder::class);

        $regular = Shift::firstOrCreate(
            ['name' => 'Regular Office'],
            ['shift_in' => '08:00:00', 'shift_out' => '17:00:00', 'schedule_minutes' => 540]
        );
        $morning = Shift::firstOrCreate(
            ['name' => 'Morning Shift A'],
            ['shift_in' => '07:00:00', 'shift_out' => '16:00:00', 'schedule_minutes' => 540]
        );
        $mid = Shift::firstOrCreate(
            ['name' => 'Mid Shift B'],
            ['shift_in' => '09:00:00', 'shift_out' => '18:00:00', 'schedule_minutes' => 540]
        );

        $employeesData = [
            ['EMP-2024-001', 'Budi Santoso', 'budi.santoso@company.co.id', 'Senior Frontend Engineer', 'Engineering', 'Outsourcing', $regular->id, 'BS'],
            ['EMP-2024-002', 'Siti Rahmawati', 'siti.rahmawati@company.co.id', 'UI/UX Design Intern', 'Product Design', 'Magang', $regular->id, 'SR'],
            ['EMP-2024-003', 'Andi Pratama', 'andi.pratama@company.co.id', 'Backend Developer', 'Engineering', 'Outsourcing', $morning->id, 'AP'],
            ['EMP-2024-004', 'Dewi Lestari', 'dewi.lestari@company.co.id', 'HR Operations Specialist', 'Human Resources', 'Outsourcing', $regular->id, 'DL'],
            ['EMP-2024-005', 'Reza Mahendra', 'reza.mahendra@company.co.id', 'Production Supervisor', 'Operations', 'Outsourcing', $morning->id, 'RM'],
            ['EMP-2024-006', 'Nadia Kusuma', 'nadia.kusuma@company.co.id', 'QA Intern', 'Engineering', 'Magang', $mid->id, 'NK'],
        ];

        $employees = [];
        foreach ($employeesData as [$no, $name, $email, $pos, $dept, $type, $shiftId, $initials]) {
            $employees[] = Employee::updateOrCreate(
                ['employee_no' => $no],
                [
                    'name' => $name,
                    'email' => $email,
                    'position' => $pos,
                    'department' => $dept,
                    'employment_type' => $type,
                    'shift_id' => $shiftId,
                    'avatar_initials' => $initials,
                ]
            );
        }

        // Akun login: password 'password' untuk semua (ganti di production)
        User::updateOrCreate(['email' => 'hr@company.co.id'], [
            'name' => 'Admin HR', 'password' => Hash::make('password'), 'role' => 'hr', 'employee_id' => null,
        ]);
        foreach ($employees as $employee) {
            User::updateOrCreate(['email' => $employee->email], [
                'name' => $employee->name, 'password' => Hash::make('password'), 'role' => 'peserta', 'employee_id' => $employee->id,
            ]);
        }

        $calculator = new AttendanceCalculatorService();
        $officeLat = config('geofence.office_lat');
        $officeLng = config('geofence.office_lng');
        $otReasons = [
            'Production hotfix deployment',
            'Monthly payroll reconciliation',
            'Client demo preparation',
            'Database migration monitoring',
        ];

        for ($dayOffset = 1; $dayOffset <= 28; $dayOffset++) {
            $date = Carbon::today()->subDays($dayOffset);
            if ($date->isWeekend()) {
                continue;
            }

            foreach ($employees as $idx => $employee) {
                $employee->loadMissing('shift');
                $seed = ($dayOffset * 13 + $idx * 7) % 10;

                $shiftIn = Carbon::parse($employee->shift->shift_in);
                $shiftOut = Carbon::parse($employee->shift->shift_out);

                $inOffset = in_array($seed, [2, 7], true) ? (12 + $seed * 2) : -($seed + 2);
                $actualIn = $shiftIn->copy()->addMinutes($inOffset)->format('H:i:s');

                $hasOt = $employee->employment_type !== 'Magang' && in_array($seed, [1, 6], true); // magang: no overtime
                $otMinutes = $hasOt ? ($seed === 1 ? 120 : 90) : 0;
                $actualOut = $shiftOut->copy()->addMinutes($hasOt ? $otMinutes : 5)->format('H:i:s');

                $otReason = $hasOt ? $otReasons[($dayOffset + $idx) % count($otReasons)] : null;
                if ($hasOt) {
                    // Overtime on attendance must come from an approved request (see Attendance::syncOvertime)
                    OvertimeRequest::updateOrCreate(
                        ['employee_id' => $employee->id, 'overtime_date' => $date->toDateString()],
                        [
                            'start_time' => $employee->shift->shift_out,
                            'end_time' => $actualOut,
                            'duration_minutes' => $otMinutes,
                            'reason' => $otReason,
                            'status' => 'Approved',
                        ]
                    );
                }

                $metrics = $calculator->calculate(
                    $employee->shift->shift_in,
                    $employee->shift->shift_out,
                    $actualIn,
                    $actualOut,
                    $employee->shift->schedule_minutes,
                    $otMinutes
                );

                Attendance::updateOrCreate(
                    [
                        'employee_id' => $employee->id,
                        'attendance_date' => $date->toDateString(),
                    ],
                    [
                        'shift_id' => $employee->shift_id,
                        'actual_in' => $actualIn,
                        'actual_out' => $actualOut,
                        'clock_in_lat' => $officeLat,
                        'clock_in_lng' => $officeLng,
                        'clock_out_lat' => $officeLat,
                        'clock_out_lng' => $officeLng,
                        'distance_in_meters' => 25,
                        'overtime_reason' => $otReason,
                        'overtime_start' => $hasOt ? $employee->shift->shift_out : null,
                        'overtime_end' => $hasOt ? $actualOut : null,
                        'overtime_minutes' => $otMinutes,
                        'overtime_hours' => round($otMinutes / 60, 2),
                        ...$metrics,
                    ]
                );
            }
        }
    }
}