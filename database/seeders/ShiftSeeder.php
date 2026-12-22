<?php

namespace Database\Seeders;

use App\Models\Shift;
use Illuminate\Database\Seeder;

class ShiftSeeder extends Seeder
{
    public function run(): void
    {
        $shifts = [
            // 4 Shift Normal (is_ramadhan = false)
            [
                'code' => 'OFFICE',
                'name' => 'OFFICE',
                'flexibility' => 'Static',
                'shift_in' => '07:30:00',
                'shift_out' => '16:35:00',
                'break_minutes' => 65, // 545 - 65 = 480 menit (asumsi sementara)
                'is_ramadhan' => false,
            ],
            [
                'code' => 'OFFICE_JUMAT',
                'name' => 'OFFICE JUMAT',
                'flexibility' => 'Static',
                'shift_in' => '07:30:00',
                'shift_out' => '16:55:00',
                'break_minutes' => 85, // 565 - 85 = 480 menit (asumsi sementara)
                'is_ramadhan' => false,
            ],
            [
                'code' => 'SHIFT_PAGI',
                'name' => 'SHIFT PAGI',
                'flexibility' => 'Static',
                'shift_in' => '06:30:00',
                'shift_out' => '15:25:00',
                'break_minutes' => 55, // 535 - 55 = 480 menit (asumsi sementara)
                'is_ramadhan' => false,
            ],
            [
                'code' => 'SHIFT_JUMAT',
                'name' => 'SHIFT JUMAT',
                'flexibility' => 'Static',
                'shift_in' => '06:30:00',
                'shift_out' => '15:40:00',
                'break_minutes' => 70, // 550 - 70 = 480 menit (asumsi sementara)
                'is_ramadhan' => false,
            ],

            // 4 Shift Ramadhan (is_ramadhan = true)
            [
                'code' => 'SHIFT012',
                'name' => 'OFFICE RM',
                'flexibility' => 'Static',
                'shift_in' => '07:00:00',
                'shift_out' => '15:45:00',
                'break_minutes' => 45, // 525 - 45 = 480 menit (asumsi sementara)
                'is_ramadhan' => true,
            ],
            [
                'code' => 'SHIFT013',
                'name' => 'OFFICE JUMAT RM',
                'flexibility' => 'Static',
                'shift_in' => '07:00:00',
                'shift_out' => '16:00:00',
                'break_minutes' => 60, // 540 - 60 = 480 menit (asumsi sementara)
                'is_ramadhan' => true,
            ],
            [
                'code' => 'SHIFT010',
                'name' => 'SHIFT PAGI RM',
                'flexibility' => 'Static',
                'shift_in' => '06:00:00',
                'shift_out' => '14:55:00',
                'break_minutes' => 55, // 535 - 55 = 480 menit (asumsi sementara)
                'is_ramadhan' => true,
            ],
            [
                'code' => 'SHIFT011',
                'name' => 'SHIFT JUMAT RM',
                'flexibility' => 'Static',
                'shift_in' => '06:00:00',
                'shift_out' => '15:10:00',
                'break_minutes' => 70, // 550 - 70 = 480 menit (asumsi sementara)
                'is_ramadhan' => true,
            ],
        ];

        foreach ($shifts as $row) {
            $grossMinutes = $this->toMinutes($row['shift_out']) - $this->toMinutes($row['shift_in']);
            $scheduleMinutes = max(0, $grossMinutes - $row['break_minutes']);

            Shift::updateOrCreate(
                ['code' => $row['code']],
                [
                    'name' => $row['name'],
                    'flexibility' => $row['flexibility'],
                    'shift_in' => $row['shift_in'],
                    'shift_out' => $row['shift_out'],
                    'schedule_minutes' => $scheduleMinutes,
                    'is_ramadhan' => $row['is_ramadhan'],
                    'is_selectable' => true,
                    'is_active' => true,
                ]
            );
        }
    }

    private function toMinutes(string $time): int
    {
        [$h, $m] = array_map('intval', explode(':', $time));
        return ($h * 60) + $m;
    }
}