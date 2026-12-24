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
        $accounts = User::with([
            'employee.shift',
            'employee.ramadhanShift',
            'employee.normalShifts',
            'employee.ramadhanShifts',
        ])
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
                'shift_ids' => [
                    Rule::requiredIf($isNewPeserta),
                    'nullable',
                    'array',
                    'size:2',
                ],
                'shift_ids.*' => [
                    'required',
                    'integer',
                    'distinct',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', false)),
                ],
                'ramadhan_shift_ids' => [
                    Rule::requiredIf($isNewPeserta),
                    'nullable',
                    'array',
                    'size:2',
                ],
                'ramadhan_shift_ids.*' => [
                    'required',
                    'integer',
                    'distinct',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', true)),
                ],
            ],
            [
                'department.required' => 'Department wajib dipilih.',
                'department.in' => 'Department harus salah satu dari daftar yang tersedia.',
                'shift_ids.required' => 'Shift Normal wajib dipilih tepat 2 pilihan.',
                'shift_ids.array' => 'Format pilihan Shift Normal tidak valid.',
                'shift_ids.size' => 'Shift Normal wajib dipilih tepat 2 pilihan.',
                'shift_ids.*.distinct' => 'Shift Normal tidak boleh memilih shift yang sama.',
                'shift_ids.*.exists' => 'Shift Normal yang dipilih tidak valid atau tidak aktif.',
                'ramadhan_shift_ids.required' => 'Shift Ramadhan wajib dipilih tepat 2 pilihan.',
                'ramadhan_shift_ids.array' => 'Format pilihan Shift Ramadhan tidak valid.',
                'ramadhan_shift_ids.size' => 'Shift Ramadhan wajib dipilih tepat 2 pilihan.',
                'ramadhan_shift_ids.*.distinct' => 'Shift Ramadhan tidak boleh memilih shift yang sama.',
                'ramadhan_shift_ids.*.exists' => 'Shift Ramadhan yang dipilih tidak valid atau tidak aktif.',
            ]
        );

        // Pastikan role HR tidak pernah menyimpan tipe peserta kiriman client.
        $employmentType = $validated['role'] === 'hr'
            ? null
            : ($validated['employment_type'] ?? null);

        $user = DB::transaction(function () use ($validated, $employmentType) {
            $hasRamadhanShiftCol = Schema::hasColumn('employees', 'ramadhan_shift_id');

            $normalShiftIds = !empty($validated['shift_ids'])
                ? $this->orderShiftIds($validated['shift_ids'])
                : [];
            $ramadhanShiftIds = !empty($validated['ramadhan_shift_ids'])
                ? $this->orderShiftIds($validated['ramadhan_shift_ids'])
                : [];

            if (!empty($validated['employee_id'])) {
                $employee = Employee::find($validated['employee_id']);

                if ($employee) {
                    if (empty($employee->employee_no)) {
                        $employee->employee_no = $this->generateNextEmployeeNo();
                    }
                    if (!empty($validated['department']) && Schema::hasColumn('employees', 'department')) {
                        $employee->department = $validated['department'];
                    }
                    if (!empty($normalShiftIds) && Schema::hasColumn('employees', 'shift_id')) {
                        $employee->shift_id = $normalShiftIds[0];
                    }
                    if (!empty($ramadhanShiftIds) && $hasRamadhanShiftCol) {
                        $employee->ramadhan_shift_id = $ramadhanShiftIds[0];
                    }
                    $employee->save();

                    if (!empty($normalShiftIds)) {
                        $this->syncCategoryShifts($employee, $normalShiftIds, false);
                    }
                    if (!empty($ramadhanShiftIds)) {
                        $this->syncCategoryShifts($employee, $ramadhanShiftIds, true);
                    }
                }
            } else {
                if (empty($normalShiftIds)) {
                    $normalShiftIds = $this->resolveDefaultShiftIds(false);
                }
                if (empty($ramadhanShiftIds)) {
                    $ramadhanShiftIds = $this->resolveDefaultShiftIds(true);
                }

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
                    $employee->shift_id = $normalShiftIds[0] ?? Shift::query()->value('id');
                }
                if ($hasRamadhanShiftCol) {
                    $employee->ramadhan_shift_id = $ramadhanShiftIds[0] ?? null;
                }

                $employee->save();

                if (!empty($normalShiftIds)) {
                    $this->syncCategoryShifts($employee, $normalShiftIds, false);
                }
                if (!empty($ramadhanShiftIds)) {
                    $this->syncCategoryShifts($employee, $ramadhanShiftIds, true);
                }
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

        $user->load([
            'employee.shift',
            'employee.ramadhanShift',
            'employee.normalShifts',
            'employee.ramadhanShifts',
        ]);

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
                'shift_ids' => ['nullable', 'array', 'size:2'],
                'shift_ids.*' => [
                    'required',
                    'integer',
                    'distinct',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', false)),
                ],
                'ramadhan_shift_ids' => ['nullable', 'array', 'size:2'],
                'ramadhan_shift_ids.*' => [
                    'required',
                    'integer',
                    'distinct',
                    Rule::exists('shifts', 'id')->where(fn ($q) => $q
                        ->where('is_selectable', true)
                        ->where('is_active', true)
                        ->where('is_ramadhan', true)),
                ],
            ],
            [
                'department.in' => 'Department harus salah satu dari daftar yang tersedia.',
                'shift_ids.array' => 'Format pilihan Shift Normal tidak valid.',
                'shift_ids.size' => 'Shift Normal wajib dipilih tepat 2 pilihan.',
                'shift_ids.*.distinct' => 'Shift Normal tidak boleh memilih shift yang sama.',
                'shift_ids.*.exists' => 'Shift Normal yang dipilih tidak valid atau tidak aktif.',
                'ramadhan_shift_ids.array' => 'Format pilihan Shift Ramadhan tidak valid.',
                'ramadhan_shift_ids.size' => 'Shift Ramadhan wajib dipilih tepat 2 pilihan.',
                'ramadhan_shift_ids.*.distinct' => 'Shift Ramadhan tidak boleh memilih shift yang sama.',
                'ramadhan_shift_ids.*.exists' => 'Shift Ramadhan yang dipilih tidak valid atau tidak aktif.',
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
                $normalShiftIds = !empty($validated['shift_ids'])
                    ? $this->orderShiftIds($validated['shift_ids'])
                    : [];
                $ramadhanShiftIds = !empty($validated['ramadhan_shift_ids'])
                    ? $this->orderShiftIds($validated['ramadhan_shift_ids'])
                    : [];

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
                if (!empty($normalShiftIds) && Schema::hasColumn('employees', 'shift_id')) {
                    $employee->shift_id = $normalShiftIds[0];
                }
                if (!empty($ramadhanShiftIds) && Schema::hasColumn('employees', 'ramadhan_shift_id')) {
                    $employee->ramadhan_shift_id = $ramadhanShiftIds[0];
                }
                $employee->save();

                if (!empty($normalShiftIds)) {
                    $this->syncCategoryShifts($employee, $normalShiftIds, false);
                }
                if (!empty($ramadhanShiftIds)) {
                    $this->syncCategoryShifts($employee, $ramadhanShiftIds, true);
                }
            }
        });

        $user->load([
            'employee.shift',
            'employee.ramadhanShift',
            'employee.normalShifts',
            'employee.ramadhanShifts',
        ]);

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

    private function resolveDefaultShiftIds(bool $isRamadhan): array
    {
        $preferredCodes = $isRamadhan
            ? ['SHIFT012', 'SHIFT013']
            : ['OFFICE', 'OFFICE_JUMAT'];

        $ids = Shift::selectable()
            ->where('is_ramadhan', $isRamadhan)
            ->whereIn('code', $preferredCodes)
            ->pluck('id')
            ->all();

        if (count($ids) < 2) {
            $ids = Shift::selectable()
                ->where('is_ramadhan', $isRamadhan)
                ->orderBy('code')
                ->limit(2)
                ->pluck('id')
                ->all();
        }

        return $this->orderShiftIds($ids);
    }

    private function orderShiftIds(array $shiftIds): array
    {
        $ids = array_values(array_unique(array_map('intval', $shiftIds)));
        if (count($ids) <= 1) {
            return $ids;
        }

        $position = array_flip($ids);
        $shifts = Shift::query()->whereIn('id', $ids)->get()->keyBy('id');

        usort($ids, function (int $a, int $b) use ($shifts, $position) {
            $shiftA = $shifts->get($a);
            $shiftB = $shifts->get($b);
            $isJumatA = $shiftA && str_contains(strtoupper($shiftA->code . ' ' . $shiftA->name), 'JUMAT');
            $isJumatB = $shiftB && str_contains(strtoupper($shiftB->code . ' ' . $shiftB->name), 'JUMAT');

            if ($isJumatA !== $isJumatB) {
                return $isJumatA ? 1 : -1;
            }

            return $position[$a] <=> $position[$b];
        });

        return $ids;
    }

    private function syncCategoryShifts(Employee $employee, array $orderedIds, bool $isRamadhan): void
    {
        DB::table('employee_shifts')
            ->where('employee_id', $employee->id)
            ->where('is_ramadhan', $isRamadhan)
            ->delete();

        $now = now();
        $rows = [];
        foreach (array_values($orderedIds) as $index => $shiftId) {
            $rows[] = [
                'employee_id' => $employee->id,
                'shift_id' => (int) $shiftId,
                'is_ramadhan' => $isRamadhan,
                'sort_order' => $index + 1,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if (!empty($rows)) {
            DB::table('employee_shifts')->insert($rows);
        }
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

    private function formatShiftItem(Shift $shift): array
    {
        return [
            'id' => (int) $shift->id,
            'name' => $shift->name,
            'code' => $shift->code,
            'shiftIn' => $shift->shift_in ? substr((string) $shift->shift_in, 0, 5) : null,
            'shiftOut' => $shift->shift_out ? substr((string) $shift->shift_out, 0, 5) : null,
            'isRamadhan' => (bool) $shift->is_ramadhan,
            'isSelectable' => (bool) $shift->is_selectable,
            'isActive' => (bool) $shift->is_active,
        ];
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

        $normalShifts = $employee?->relationLoaded('normalShifts')
            ? $employee->normalShifts
            : collect();
        if ($normalShifts->isEmpty() && $shift) {
            $normalShifts = collect([$shift]);
        }

        $ramadhanShifts = $employee?->relationLoaded('ramadhanShifts')
            ? $employee->ramadhanShifts
            : collect();
        if ($ramadhanShifts->isEmpty() && $ramadhanShift) {
            $ramadhanShifts = collect([$ramadhanShift]);
        }

        $primaryNormal = $normalShifts->first() ?? $shift;
        $primaryRamadhan = $ramadhanShifts->first() ?? $ramadhanShift;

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
            'shiftName' => $primaryNormal?->name,
            'shiftCode' => $primaryNormal?->code,
            'shiftIn' => $primaryNormal?->shift_in ? substr((string) $primaryNormal->shift_in, 0, 5) : null,
            'shiftOut' => $primaryNormal?->shift_out ? substr((string) $primaryNormal->shift_out, 0, 5) : null,
            'shiftIsSelectable' => $primaryNormal
                ? (bool) ($primaryNormal->is_selectable && $primaryNormal->is_active && !$primaryNormal->is_ramadhan)
                : false,
            'normalShiftIds' => $normalShifts->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
            'normalShifts' => $normalShifts->map(fn (Shift $s) => $this->formatShiftItem($s))->values()->all(),
            'ramadhanShiftId' => $employee?->ramadhan_shift_id,
            'ramadhanShiftName' => $primaryRamadhan?->name,
            'ramadhanShiftCode' => $primaryRamadhan?->code,
            'ramadhanShiftIn' => $primaryRamadhan?->shift_in ? substr((string) $primaryRamadhan->shift_in, 0, 5) : null,
            'ramadhanShiftOut' => $primaryRamadhan?->shift_out ? substr((string) $primaryRamadhan->shift_out, 0, 5) : null,
            'ramadhanShiftIsSelectable' => $primaryRamadhan
                ? (bool) ($primaryRamadhan->is_selectable && $primaryRamadhan->is_active && $primaryRamadhan->is_ramadhan)
                : false,
            'ramadhanShiftIds' => $ramadhanShifts->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
            'ramadhanShifts' => $ramadhanShifts->map(fn (Shift $s) => $this->formatShiftItem($s))->values()->all(),
        ];
    }
}