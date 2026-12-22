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

    private const DEPARTMENTS = [
        'Sales',
        'Engineering',
        'QC/QA',
        'Purchasing',
        'PPIC',
        'Production',
        'HRGA',
        'MR',
    ];

    public function index(): JsonResponse
    {
        $accounts = User::with(['employee.shift', 'employee.ramadhanShift'])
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

        $validated = $request->validate(
            [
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
                'department' => [
                    Rule::requiredIf($isNewPeserta),
                    'nullable',
                    'string',
                    Rule::in(self::DEPARTMENTS),
                ],
                'shift_id' => [
                    Rule::requiredIf($isNewPeserta),
                    'nullable',
                    'integer',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', false)),
                ],
                'ramadhan_shift_id' => [
                    Rule::requiredIf($isNewPeserta),
                    'nullable',
                    'integer',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', true)),
                ],
            ],
            [
                'department.required' => 'Department wajib dipilih.',
                'department.in' => 'Department harus salah satu dari daftar yang tersedia.',
                'shift_id.required' => 'Shift Normal wajib dipilih.',
                'shift_id.exists' => 'Shift Normal yang dipilih tidak valid.',
                'ramadhan_shift_id.required' => 'Shift Ramadhan wajib dipilih.',
                'ramadhan_shift_id.exists' => 'Shift Ramadhan yang dipilih tidak valid.',
            ]
        );

        // Pastikan role HR tidak pernah menyimpan tipe peserta kiriman client.
        $employmentType = $validated['role'] === 'hr'
            ? null
            : ($validated['employment_type'] ?? null);

        $user = DB::transaction(function () use ($validated, $employmentType) {
            $hasRamadhanShiftCol = Schema::hasColumn('employees', 'ramadhan_shift_id');

            if (!empty($validated['employee_id'])) {
                $employee = Employee::find($validated['employee_id']);

                if ($employee) {
                    if (empty($employee->employee_no)) {
                        $employee->employee_no = $this->generateNextEmployeeNo();
                    }
                    if (!empty($validated['department']) && Schema::hasColumn('employees', 'department')) {
                        $employee->department = $validated['department'];
                    }
                    if (!empty($validated['shift_id']) && Schema::hasColumn('employees', 'shift_id')) {
                        $employee->shift_id = $validated['shift_id'];
                    }
                    if (!empty($validated['ramadhan_shift_id']) && $hasRamadhanShiftCol) {
                        $employee->ramadhan_shift_id = $validated['ramadhan_shift_id'];
                    }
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
                    $employee->department = $validated['department']
                        ?? ($validated['role'] === 'hr' ? 'HRGA' : 'Production');
                }
                if (Schema::hasColumn('employees', 'shift_id')) {
                    $employee->shift_id = $validated['shift_id']
                        ?? Shift::selectable()->normal()->orderBy('code')->value('id')
                        ?? Shift::query()->value('id');
                }
                if ($hasRamadhanShiftCol) {
                    $employee->ramadhan_shift_id = $validated['ramadhan_shift_id']
                        ?? Shift::selectable()->ramadhan()->orderBy('code')->value('id');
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

        $user->load(['employee.shift', 'employee.ramadhanShift']);

        return response()->json([
            'message' => 'Akun berhasil ditambahkan.',
            'data' => $this->formatAccount($user),
            'nextEmployeeNo' => $this->generateNextEmployeeNo(),
        ], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate(
            [
                'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
                'employee_name' => ['required', 'string', 'max:255'],
                'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
                'password' => ['nullable', 'string', 'min:6'],
                'role' => ['required', Rule::in(['hr', 'peserta'])],
                'employment_type' => ['nullable', Rule::in(self::EMPLOYMENT_TYPES)],
                'department' => ['nullable', 'string', Rule::in(self::DEPARTMENTS)],
                'shift_id' => [
                    'nullable',
                    'integer',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', false)),
                ],
                'ramadhan_shift_id' => [
                    'nullable',
                    'integer',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', true)),
                ],
            ],
            [
                'department.in' => 'Department harus salah satu dari daftar yang tersedia.',
                'shift_id.exists' => 'Shift Normal yang dipilih tidak valid.',
                'ramadhan_shift_id.exists' => 'Shift Ramadhan yang dipilih tidak valid.',
            ]
        );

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
                if (!empty($validated['department']) && Schema::hasColumn('employees', 'department')) {
                    $employee->department = $validated['department'];
                }
                if (!empty($validated['shift_id']) && Schema::hasColumn('employees', 'shift_id')) {
                    $employee->shift_id = $validated['shift_id'];
                }
                if (!empty($validated['ramadhan_shift_id']) && Schema::hasColumn('employees', 'ramadhan_shift_id')) {
                    $employee->ramadhan_shift_id = $validated['ramadhan_shift_id'];
                }
                $employee->save();
            }
        });

        $user->load(['employee.shift', 'employee.ramadhanShift']);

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

        $employee = $user->employee;
        $shift = $employee?->shift;
        $ramadhanShift = $employee?->ramadhanShift;

        return [
            'id' => $user->id,
            'employeeId' => $user->employee_id,
            'employeeNo' => $employee?->employee_no,
            'employeeName' => $employee?->name ?? $user->name,
            'email' => $user->email,
            'password' => $decryptedPassword,
            'role' => $user->role,
            'employmentType' => $employee?->employment_type,
            'department' => $employee?->department,
            'shiftId' => $employee?->shift_id,
            'shiftName' => $shift?->name,
            'shiftCode' => $shift?->code,
            'shiftIn' => $shift?->shift_in ? substr((string) $shift->shift_in, 0, 5) : null,
            'shiftOut' => $shift?->shift_out ? substr((string) $shift->shift_out, 0, 5) : null,
            'shiftIsSelectable' => $shift
                ? (bool) ($shift->is_selectable && $shift->is_active && !$shift->is_ramadhan)
                : false,
            'ramadhanShiftId' => $employee?->ramadhan_shift_id,
            'ramadhanShiftName' => $ramadhanShift?->name,
            'ramadhanShiftCode' => $ramadhanShift?->code,
            'ramadhanShiftIn' => $ramadhanShift?->shift_in ? substr((string) $ramadhanShift->shift_in, 0, 5) : null,
            'ramadhanShiftOut' => $ramadhanShift?->shift_out ? substr((string) $ramadhanShift->shift_out, 0, 5) : null,
            'ramadhanShiftIsSelectable' => $ramadhanShift
                ? (bool) ($ramadhanShift->is_selectable && $ramadhanShift->is_active && $ramadhanShift->is_ramadhan)
                : false,
        ];
    }
}