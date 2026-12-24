<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Shift;
use Illuminate\Http\JsonResponse;

class ShiftController extends Controller
{
    public function index(): JsonResponse
    {
        $shifts = Shift::query()
            ->selectable()
            ->orderBy('is_ramadhan')
            ->orderBy('code')
            ->get()
            ->map(fn (Shift $shift) => [
                'id' => $shift->id,
                'name' => $shift->name,
                'code' => $shift->code,
                'flexibility' => $shift->flexibility,
                'shiftIn' => substr((string) $shift->shift_in, 0, 5),
                'shiftOut' => substr((string) $shift->shift_out, 0, 5),
                'scheduleMinutes' => (int) $shift->schedule_minutes,
                'isRamadhan' => (bool) $shift->is_ramadhan,
                'isActive' => (bool) $shift->is_active,
            ])
            ->values();

        return response()->json([
            'data' => $shifts,
            'normal' => $shifts->where('isRamadhan', false)->values(),
            'ramadhan' => $shifts->where('isRamadhan', true)->values(),
        ]);
    }
}