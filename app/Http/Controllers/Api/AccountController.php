<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\Shift;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    private const EMPLOYMENT_TYPES = ['Magang', 'Outsourcing', 'Driver'];

    public function index(): JsonResponse
    {
        $accounts = User::with('employee')
            ->orderByDesc('id')
            ->get()
            ->map(fn (User $user) => $this->formatAccount($user));

        return response()->json([
            'data' => $accounts,
            'nextEmployeeNo' => $this->generateNextEmployeeNo(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $isNewPeserta = $request->input('role') === 'peserta' && empty($request->input('employee_id'));

        $validated = $request->validate([
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'employee_name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', Rule::in(['hr', 'peserta'])],
            'employment_type' => [
                Rule::requiredIf($isNewPeserta),
                'nullable',
                Rule::in(self::EMPLOYMENT_TYPES),
            ],
        ]);

        // Pastikan role HR tidak pernah menyimpan tipe peserta kiriman client.
        $employmentType = $validated['role'] === 'hr'
            ? null
            : ($validated['employment_type'] ?? null);

        $user = DB::transaction(function () use ($validated, $employmentType) {
            if (!empty($validated['employee_id'])) {
                $employee = Employee::find($validated['employee_id']);

                if ($employee && empty($employee->employee_no)) {
                    $employee->employee_no = $this->generateNextEmployeeNo();
                    $employee->save();
                }
            } else {
                $employee = new Employee();
                $employee->employee_no = $this->generateNextEmployeeNo();
                $employee->name = $validated['employee_name'];

                if (Schema::hasColumn('employees', 'email')) {
                    $employee->email = $validated['email'];
                }
                if (Schema::hasColumn('employees', 'employment_type')) {
                    // Kolom employees.employment_type NOT NULL di PostgreSQL,
                    // sehingga akun HR baru tetap memakai nilai fallback 'Outsourcing'.
                    $employee->employment_type = $validated['role'] === 'hr'
                        ? 'Outsourcing'
                        : ($employmentType ?? 'Magang');
                }
                if (Schema::hasColumn('employees', 'position')) {
                    $employee->position = match (true) {
                        $validated['role'] === 'hr' => 'HR Administrator',
                        $employmentType === 'Driver' => 'Driver',
                        default => 'Peserta',
                    };
                }
                if (Schema::hasColumn('employees', 'department')) {
                    $employee->department = $validated['role'] === 'hr' ? 'HR & GA' : 'Production';
                }
                if (Schema::hasColumn('employees', 'shift_id')) {
                    $employee->shift_id = Shift::query()->value('id');
                }

                $employee->save();
            }

            return User::create([
                'employee_id' => $employee?->id,
                'name' => $validated['employee_name'],
                'email' => $validated['email'],
                'password' => $validated['password'], // otomatis di-hash oleh cast User
                'plain_password' => Crypt::encryptString($validated['password']),
                'role' => $validated['role'],
            ]);
        });

        $user->load('employee');

        return response()->json([
            'message' => 'Akun berhasil ditambahkan.',
            'data' => $this->formatAccount($user),
            'nextEmployeeNo' => $this->generateNextEmployeeNo(),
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
            'employment_type' => ['nullable', Rule::in(self::EMPLOYMENT_TYPES)],
        ]);

        DB::transaction(function () use ($user, $validated) {
            $user->employee_id = $validated['employee_id'] ?? $user->employee_id;
            $user->name = $validated['employee_name'];
            $user->email = $validated['email'];
            $user->role = $validated['role'];

            if (!empty($validated['password'])) {
                $user->password = $validated['password'];
                $user->plain_password = Crypt::encryptString($validated['password']);
            }

            $user->save();

            if ($user->employee_id && ($employee = Employee::find($user->employee_id))) {
                $employee->name = $validated['employee_name'];
                if (Schema::hasColumn('employees', 'email')) {
                    $employee->email = $validated['email'];
                }
                if (
                    $validated['role'] === 'peserta'
                    && !empty($validated['employment_type'])
                    && Schema::hasColumn('employees', 'employment_type')
                ) {
                    $employee->employment_type = $validated['employment_type'];
                }
                $employee->save();
            }
        });

        $user->load('employee');

        return response()->json([
            'message' => 'Akun berhasil diperbarui.',
            'data' => $this->formatAccount($user),
            'nextEmployeeNo' => $this->generateNextEmployeeNo(),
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
            'nextEmployeeNo' => $this->generateNextEmployeeNo(),
        ]);
    }

    private function generateNextEmployeeNo(): string
    {
        $year = now()->format('Y');
        $maxNumber = 0;

        $existingCodes = Employee::query()
            ->whereNotNull('employee_no')
            ->pluck('employee_no');

        foreach ($existingCodes as $code) {
            if (preg_match('/^EMP-\d{4}-(\d+)$/', (string) $code, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNumber) {
                    $maxNumber = $num;
                }
            }
        }

        $nextNumber = $maxNumber + 1;
        $candidate = sprintf('EMP-%s-%03d', $year, $nextNumber);

        while (Employee::query()->where('employee_no', $candidate)->exists()) {
            $nextNumber++;
            $candidate = sprintf('EMP-%s-%03d', $year, $nextNumber);
        }

        return $candidate;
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
            'employmentType' => $user->employee?->employment_type,
        ];
    }
}