<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AttendanceAdjustmentController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\GeofenceZoneController;
use App\Http\Controllers\Api\LeaveRequestController;
use App\Http\Controllers\Api\OvertimeController;
use App\Http\Controllers\Api\ShiftController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok', 'db' => 'postgresql']));

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/leave-requests/{leaveRequest}/attachment', [LeaveRequestController::class, 'attachment']);
    Route::get('/geofence-zones', [GeofenceZoneController::class, 'index']);
});

Route::middleware(['auth:sanctum', 'can:peserta'])->group(function () {
    Route::post('/attendance/clock-in', [AttendanceController::class, 'clockIn']);
    Route::post('/attendance/clock-out', [AttendanceController::class, 'clockOut']);
    Route::post('/overtime-requests', [OvertimeController::class, 'store']);
    Route::post('/leave-requests', [LeaveRequestController::class, 'store']);
    Route::get('/me/attendance', [AttendanceController::class, 'myHistory']);
    Route::get('/me/overtime-requests', [OvertimeController::class, 'mine']);
    Route::get('/me/leave-requests', [LeaveRequestController::class, 'mine']);
    Route::get('/me/geofence-zones', [GeofenceZoneController::class, 'mine']);
});

Route::middleware(['auth:sanctum', 'can:hr'])->group(function () {
    Route::get('/employees', [EmployeeController::class, 'index']);
    Route::get('/employees/{employee}/attendance', [AttendanceController::class, 'employeeMonthlyHistory']);
    Route::get('/shifts', [ShiftController::class, 'index']);
    Route::get('/overtime-requests', [OvertimeController::class, 'index']);
    Route::patch('/overtime-requests/{overtimeRequest}/status', [OvertimeController::class, 'updateStatus']);
    Route::get('/leave-requests', [LeaveRequestController::class, 'index']);
    Route::patch('/leave-requests/{leaveRequest}/status', [LeaveRequestController::class, 'updateStatus']);
    Route::get('/admin/attendance-report', [AttendanceController::class, 'adminReport']);
    Route::get('/admin/attendance-report/export', [AttendanceController::class, 'exportCsv']);

    // Attendance Adjustments (HR Koreksi & Hapus Presensi)
    Route::post('/admin/attendances/adjust', [AttendanceAdjustmentController::class, 'adjust']);
    Route::patch('/admin/attendances/{attendance}', [AttendanceAdjustmentController::class, 'update']);
    Route::get('/admin/attendances/{attendance}/adjustments', [AttendanceAdjustmentController::class, 'history']);
    Route::delete('/admin/attendances/{attendance}', [AttendanceAdjustmentController::class, 'destroy']);

    // Account Settings CRUD
    Route::get('/accounts', [AccountController::class, 'index']);
    Route::post('/accounts', [AccountController::class, 'store']);
    Route::put('/accounts/{user}', [AccountController::class, 'update']);
    Route::delete('/accounts/{user}', [AccountController::class, 'destroy']);

    // Geofence Zones Management
    Route::post('/geofence-zones', [GeofenceZoneController::class, 'store']);
    Route::match(['put', 'patch'], '/geofence-zones/{geofenceZone}', [GeofenceZoneController::class, 'update']);
});