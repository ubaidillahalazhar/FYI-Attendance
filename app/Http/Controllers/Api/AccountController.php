<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    public function index(): JsonResponse
    {
        $accounts = User::with('employee')
            ->orderByDesc('id')
            ->get()
            ->map(fn (User $user) => $this->formatAccount($user));

        return response()->json([
            'data' => $accounts,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'employee_name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', Rule::in(['hr', 'peserta'])],
        ]);

        $employee = !empty($validated['employee_id'])
            ? Employee::find($validated['employee_id'])
            : null;

        $user = User::create([
            'employee_id' => $employee?->id,
            'name' => $validated['employee_name'],
            'email' => $validated['email'],
            'password' => $validated['password'], // otomatis di-hash oleh cast User
            'plain_password' => Crypt::encryptString($validated['password']),
            'role' => $validated['role'],
        ]);

        $user->load('employee');

        return response()->json([
            'message' => 'Akun berhasil ditambahkan.',
            'data' => $this->formatAccount($user),
        ], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'employee_name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:6'],
            'role' => ['required', Rule::in(['hr', 'peserta'])],
        ]);

        $user->employee_id = $validated['employee_id'] ?? null;
        $user->name = $validated['employee_name'];
        $user->email = $validated['email'];
        $user->role = $validated['role'];

        if (!empty($validated['password'])) {
            $user->password = $validated['password'];
            $user->plain_password = Crypt::encryptString($validated['password']);
        }

        $user->save();
        $user->load('employee');

        return response()->json([
            'message' => 'Akun berhasil diperbarui.',
            'data' => $this->formatAccount($user),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($request->user()?->id === $user->id) {
            return response()->json([
                'message' => 'Tidak dapat menghapus akun yang sedang digunakan login.',
            ], 422);
        }

        $user->delete();

        return response()->json([
            'message' => 'Akun berhasil dihapus.',
        ]);
    }

    private function formatAccount(User $user): array
    {
        $decryptedPassword = null;
        if (!empty($user->plain_password)) {
            try {
                $decryptedPassword = Crypt::decryptString($user->plain_password);
            } catch (\Throwable) {
                $decryptedPassword = null;
            }
        }

        return [
            'id' => $user->id,
            'employeeId' => $user->employee_id,
            'employeeNo' => $user->employee?->employee_no,
            'employeeName' => $user->employee?->name ?? $user->name,
            'email' => $user->email,
            'password' => $decryptedPassword,
            'role' => $user->role,
        ];
    }
}
