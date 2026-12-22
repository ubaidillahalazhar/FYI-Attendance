import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Eye,
  EyeOff,
  Copy,
  Check,
  Pencil,
  Trash2,
  X,
  KeyRound,
  ShieldCheck,
  Hash,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { accountApi, shiftApi, USE_MOCK } from '../../services/api';

const EMPLOYMENT_TYPES = ['Magang', 'Outsourcing', 'Driver'];

const DEPARTMENTS = [
  'Sales',
  'Engineering',
  'QC/QA',
  'Purchasing',
  'PPIC',
  'Production',
  'HRGA',
  'MR',
];

const MOCK_SHIFTS = {
  normal: [
    { id: 101, code: 'OFFICE', name: 'OFFICE', shiftIn: '07:30', shiftOut: '16:35', isRamadhan: false },
    { id: 102, code: 'OFFICE_JUMAT', name: 'OFFICE JUMAT', shiftIn: '07:30', shiftOut: '16:55', isRamadhan: false },
    { id: 103, code: 'SHIFT_PAGI', name: 'SHIFT PAGI', shiftIn: '06:30', shiftOut: '15:25', isRamadhan: false },
    { id: 104, code: 'SHIFT_JUMAT', name: 'SHIFT JUMAT', shiftIn: '06:30', shiftOut: '15:40', isRamadhan: false },
  ],
  ramadhan: [
    { id: 201, code: 'SHIFT012', name: 'OFFICE RM', shiftIn: '07:00', shiftOut: '15:45', isRamadhan: true },
    { id: 202, code: 'SHIFT013', name: 'OFFICE JUMAT RM', shiftIn: '07:00', shiftOut: '16:00', isRamadhan: true },
    { id: 203, code: 'SHIFT010', name: 'SHIFT PAGI RM', shiftIn: '06:00', shiftOut: '14:55', isRamadhan: true },
    { id: 204, code: 'SHIFT011', name: 'SHIFT JUMAT RM', shiftIn: '06:00', shiftOut: '15:10', isRamadhan: true },
  ],
};

const MOCK_ACCOUNTS = [
  {
    id: 1,
    employeeId: null,
    employeeNo: null,
    employeeName: 'Admin HR',
    email: 'admin.hr@yahata.co.id',
    password: 'AdminYahata#2026',
    role: 'hr',
    employmentType: null,
    department: 'HRGA',
    shiftId: 101,
    shiftName: 'OFFICE',
    shiftCode: 'OFFICE',
    shiftIn: '07:30',
    shiftOut: '16:35',
    ramadhanShiftId: 201,
    ramadhanShiftName: 'OFFICE RM',
    ramadhanShiftCode: 'SHIFT012',
    ramadhanShiftIn: '07:00',
    ramadhanShiftOut: '15:45',
  },
  {
    id: 2,
    employeeId: 1,
    employeeNo: 'EMP-2024-001',
    employeeName: 'Budi Santoso',
    email: 'budi.santoso@yahata.co.id',
    password: 'BudiPKL#001',
    role: 'peserta',
    employmentType: 'Magang',
    department: 'Engineering',
    shiftId: 101,
    shiftName: 'OFFICE',
    shiftCode: 'OFFICE',
    shiftIn: '07:30',
    shiftOut: '16:35',
    ramadhanShiftId: 201,
    ramadhanShiftName: 'OFFICE RM',
    ramadhanShiftCode: 'SHIFT012',
    ramadhanShiftIn: '07:00',
    ramadhanShiftOut: '15:45',
  },
  {
    id: 3,
    employeeId: 2,
    employeeNo: 'EMP-2024-002',
    employeeName: 'Siti Rahmawati',
    email: 'siti.rahmawati@yahata.co.id',
    password: 'SitiPKL#002',
    role: 'peserta',
    employmentType: 'Outsourcing',
    department: 'Production',
    shiftId: 103,
    shiftName: 'SHIFT PAGI',
    shiftCode: 'SHIFT_PAGI',
    shiftIn: '06:30',
    shiftOut: '15:25',
    ramadhanShiftId: 203,
    ramadhanShiftName: 'SHIFT PAGI RM',
    ramadhanShiftCode: 'SHIFT010',
    ramadhanShiftIn: '06:00',
    ramadhanShiftOut: '14:55',
  },
];

const INITIAL_FORM = {
  employeeId: '',
  employeeNo: '',
  employeeName: '',
  email: '',
  password: '',
  role: 'peserta',
  employmentType: 'Magang',
  department: '',
  shiftId: '',
  ramadhanShiftId: '',
};

const ROLE_LABELS = {
  hr: 'HR Administrator',
  peserta: 'Peserta',
};

const inputCls =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-800 transition-colors duration-200 hover:border-slate-400 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20';

function computeNextEmployeeNo(employees = [], accounts = []) {
  const year = new Date().getFullYear();
  let maxNum = 0;

  const codes = [
    ...employees.map((e) => e.employeeNo),
    ...accounts.map((a) => a.employeeNo),
  ].filter(Boolean);

  for (const code of codes) {
    const match = String(code).match(/^EMP-\d{4}-(\d+)$/);
    if (match) {
      const parsed = Number(match[1]);
      if (parsed > maxNum) maxNum = parsed;
    }
  }

  return `EMP-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

function formatShiftOption(shift) {
  return `${shift.name} (${shift.code}) · ${shift.shiftIn}–${shift.shiftOut}`;
}

export default function AccountSettings({ employees = [], onRefreshEmployees }) {
  const [accounts, setAccounts] = useState(() => (USE_MOCK ? MOCK_ACCOUNTS : []));
  const [shifts, setShifts] = useState(() =>
    USE_MOCK ? MOCK_SHIFTS : { normal: [], ramadhan: [] }
  );
  const [shiftLoadError, setShiftLoadError] = useState('');
  const [serverNextEmployeeNo, setServerNextEmployeeNo] = useState('');
  const [loading, setLoading] = useState(!USE_MOCK);
  const [pageError, setPageError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isHrRole = formData.role === 'hr';
  const isNewRecord = !editingAccount && !formData.employeeId;
  const showEmploymentTypeField = isNewRecord;
  const needsEmploymentType = isNewRecord && !isHrRole;
  const needsOrgAndShifts = isNewRecord && !isHrRole;

  const autoEmployeeNo = useMemo(
    () => serverNextEmployeeNo || computeNextEmployeeNo(employees, accounts),
    [serverNextEmployeeNo, employees, accounts]
  );

  const currentEmployeeMeta = useMemo(() => {
    if (editingAccount) return editingAccount;
    if (!formData.employeeId) return null;
    return employees.find((item) => String(item.id) === String(formData.employeeId)) || null;
  }, [editingAccount, formData.employeeId, employees]);

  const hasLegacyDepartment = Boolean(
    currentEmployeeMeta?.department && !DEPARTMENTS.includes(currentEmployeeMeta.department)
  );
  const hasLegacyNormalShift = Boolean(
    shifts.normal.length > 0 &&
      currentEmployeeMeta?.shiftId &&
      !shifts.normal.some((s) => String(s.id) === String(currentEmployeeMeta.shiftId))
  );
  const hasLegacyRamadhanShift = Boolean(
    shifts.ramadhan.length > 0 &&
      currentEmployeeMeta?.ramadhanShiftId &&
      !shifts.ramadhan.some((s) => String(s.id) === String(currentEmployeeMeta.ramadhanShiftId))
  );

  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;
    setLoading(true);

    Promise.allSettled([accountApi.list(), shiftApi.list()])
      .then(([accRes, shiftRes]) => {
        if (!active) return;

        if (accRes.status === 'fulfilled') {
          setAccounts(accRes.value.data || []);
          if (accRes.value.nextEmployeeNo) setServerNextEmployeeNo(accRes.value.nextEmployeeNo);
          setPageError('');
        } else {
          setPageError(accRes.reason?.message || 'Gagal memuat daftar akun.');
        }

        if (shiftRes.status === 'fulfilled') {
          const payload = shiftRes.value || {};
          const list = Array.isArray(payload.data) ? payload.data : [];
          setShifts({
            normal: Array.isArray(payload.normal)
              ? payload.normal
              : list.filter((s) => !s.isRamadhan),
            ramadhan: Array.isArray(payload.ramadhan)
              ? payload.ramadhan
              : list.filter((s) => s.isRamadhan),
          });
          setShiftLoadError('');
        } else {
          setShiftLoadError(shiftRes.reason?.message || 'Gagal memuat daftar shift.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, submitting]);

  const toggleRowPassword = (id) => {
    setVisiblePasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPassword = async (id, password) => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Abaikan jika browser memblokir clipboard
    }
  };

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let generated = 'YFI-';
    for (let i = 0; i < 8; i += 1) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: generated }));
    setShowModalPassword(true);
  };

  const openAddModal = () => {
    setEditingAccount(null);
    setFormData({
      ...INITIAL_FORM,
      employeeNo: autoEmployeeNo,
    });
    setFormError('');
    setShowModalPassword(false);
    setIsModalOpen(true);
  };

  const openEditModal = (account) => {
    const matchedDept = DEPARTMENTS.includes(account.department) ? account.department : '';
    const matchedShiftId =
      account.shiftId && shifts.normal.some((s) => String(s.id) === String(account.shiftId))
        ? String(account.shiftId)
        : '';
    const matchedRamadhanShiftId =
      account.ramadhanShiftId &&
      shifts.ramadhan.some((s) => String(s.id) === String(account.ramadhanShiftId))
        ? String(account.ramadhanShiftId)
        : '';

    setEditingAccount(account);
    setFormData({
      employeeId: account.employeeId ? String(account.employeeId) : '',
      employeeNo: account.employeeNo || '-',
      employeeName: account.employeeName || '',
      email: account.email || '',
      password: account.password || '',
      role: account.role || 'peserta',
      employmentType: account.role === 'hr' ? '' : account.employmentType || '',
      department: matchedDept,
      shiftId: matchedShiftId,
      ramadhanShiftId: matchedRamadhanShiftId,
    });
    setFormError('');
    setShowModalPassword(false);
    setIsModalOpen(true);
  };

  const handleRoleChange = (nextRole) => {
    setFormData((prev) => ({
      ...prev,
      role: nextRole,
      employmentType: nextRole === 'hr' ? '' : (prev.employmentType || 'Magang'),
      department: nextRole === 'hr' && !prev.department ? 'HRGA' : prev.department,
    }));
  };

  const handleSelectEmployee = (selectedId) => {
    if (!selectedId) {
      setFormData((prev) => ({
        ...prev,
        employeeId: '',
        employeeNo: editingAccount ? editingAccount.employeeNo || '-' : autoEmployeeNo,
        employmentType: prev.role === 'hr' ? '' : (prev.employmentType || 'Magang'),
      }));
      return;
    }

    const emp = employees.find((item) => String(item.id) === String(selectedId));
    if (emp) {
      const matchedDept = DEPARTMENTS.includes(emp.department) ? emp.department : '';
      const matchedShiftId =
        emp.shiftId && shifts.normal.some((s) => String(s.id) === String(emp.shiftId))
          ? String(emp.shiftId)
          : '';
      const matchedRamadhanShiftId =
        emp.ramadhanShiftId &&
        shifts.ramadhan.some((s) => String(s.id) === String(emp.ramadhanShiftId))
          ? String(emp.ramadhanShiftId)
          : '';

      setFormData((prev) => ({
        ...prev,
        employeeId: String(emp.id),
        employeeNo: emp.employeeNo || autoEmployeeNo,
        employeeName: emp.name || prev.employeeName,
        email: emp.email || prev.email,
        role: 'peserta',
        employmentType: emp.employmentType || 'Magang',
        department: matchedDept,
        shiftId: matchedShiftId,
        ramadhanShiftId: matchedRamadhanShiftId,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.employeeName.trim() || !formData.email.trim()) {
      setFormError('Employee Name dan Email wajib diisi.');
      return;
    }
    if (!editingAccount && !formData.password.trim()) {
      setFormError('Password wajib diisi untuk akun baru.');
      return;
    }
    if (needsEmploymentType && !EMPLOYMENT_TYPES.includes(formData.employmentType)) {
      setFormError('Tipe Peserta wajib dipilih (Magang, Outsourcing, atau Driver).');
      return;
    }
    if (needsOrgAndShifts && !DEPARTMENTS.includes(formData.department)) {
      setFormError('Department wajib dipilih.');
      return;
    }
    if (needsOrgAndShifts && !formData.shiftId) {
      setFormError('Shift Normal wajib dipilih.');
      return;
    }
    if (needsOrgAndShifts && !formData.ramadhanShiftId) {
      setFormError('Shift Ramadhan wajib dipilih.');
      return;
    }

    const payload = {
      employeeId: formData.employeeId ? Number(formData.employeeId) : null,
      employeeNo: formData.employeeNo || autoEmployeeNo,
      employeeName: formData.employeeName.trim(),
      email: formData.email.trim(),
      password: formData.password.trim(),
      role: formData.role,
      employmentType: needsEmploymentType ? formData.employmentType : null,
      department: formData.department || null,
      shiftId: formData.shiftId ? Number(formData.shiftId) : null,
      ramadhanShiftId: formData.ramadhanShiftId ? Number(formData.ramadhanShiftId) : null,
    };

    if (USE_MOCK) {
      const pickedNormal = shifts.normal.find((s) => String(s.id) === String(payload.shiftId));
      const pickedRamadhan = shifts.ramadhan.find(
        (s) => String(s.id) === String(payload.ramadhanShiftId)
      );

      if (editingAccount) {
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.id === editingAccount.id
              ? {
                  ...acc,
                  ...payload,
                  employmentType: payload.role === 'hr' ? null : acc.employmentType,
                  password: payload.password || acc.password,
                  department: payload.department ?? acc.department,
                  shiftId: payload.shiftId ?? acc.shiftId,
                  shiftName: pickedNormal?.name ?? acc.shiftName,
                  shiftCode: pickedNormal?.code ?? acc.shiftCode,
                  shiftIn: pickedNormal?.shiftIn ?? acc.shiftIn,
                  shiftOut: pickedNormal?.shiftOut ?? acc.shiftOut,
                  ramadhanShiftId: payload.ramadhanShiftId ?? acc.ramadhanShiftId,
                  ramadhanShiftName: pickedRamadhan?.name ?? acc.ramadhanShiftName,
                  ramadhanShiftCode: pickedRamadhan?.code ?? acc.ramadhanShiftCode,
                  ramadhanShiftIn: pickedRamadhan?.shiftIn ?? acc.ramadhanShiftIn,
                  ramadhanShiftOut: pickedRamadhan?.shiftOut ?? acc.ramadhanShiftOut,
                }
              : acc
          )
        );
      } else {
        setAccounts((prev) => [
          {
            id: Date.now(),
            ...payload,
            department: payload.department ?? (payload.role === 'hr' ? 'HRGA' : null),
            shiftName: pickedNormal?.name ?? null,
            shiftCode: pickedNormal?.code ?? null,
            shiftIn: pickedNormal?.shiftIn ?? null,
            shiftOut: pickedNormal?.shiftOut ?? null,
            ramadhanShiftName: pickedRamadhan?.name ?? null,
            ramadhanShiftCode: pickedRamadhan?.code ?? null,
            ramadhanShiftIn: pickedRamadhan?.shiftIn ?? null,
            ramadhanShiftOut: pickedRamadhan?.shiftOut ?? null,
          },
          ...prev,
        ]);
      }
      setIsModalOpen(false);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      if (editingAccount) {
        const res = await accountApi.update(editingAccount.id, payload);
        if (res?.data) {
          setAccounts((prev) =>
            prev.map((acc) => (acc.id === editingAccount.id ? res.data : acc))
          );
        }
        if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
      } else {
        const res = await accountApi.create(payload);
        if (res?.data) {
          setAccounts((prev) => [res.data, ...prev]);
        }
        if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
      }
      if (onRefreshEmployees) {
        try {
          await onRefreshEmployees();
        } catch {
          // Abaikan jika refresh direktori gagal setelah akun berhasil disimpan
        }
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan data akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (account) => {
    if (!window.confirm(`Hapus akun ${account.employeeName} (${account.email})?`)) return;

    if (USE_MOCK) {
      setAccounts((prev) => prev.filter((acc) => acc.id !== account.id));
      return;
    }

    try {
      const res = await accountApi.remove(account.id);
      setAccounts((prev) => prev.filter((acc) => acc.id !== account.id));
      if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
    } catch (err) {
      setPageError(err.message || 'Gagal menghapus akun.');
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchText =
        !q ||
        (acc.employeeName || '').toLowerCase().includes(q) ||
        (acc.employeeNo || '').toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        (acc.department || '').toLowerCase().includes(q) ||
        (acc.shiftName || '').toLowerCase().includes(q) ||
        (acc.ramadhanShiftName || '').toLowerCase().includes(q);
      const matchRole = !roleFilter || acc.role === roleFilter;
      return matchText && matchRole;
    });
  }, [accounts, searchQuery, roleFilter]);

  return (
    <>
      <PageHeader
        title="Account Settings"
        description="Kelola daftar akun terdaftar, Employee Name, department, jadwal shift normal & Ramadhan, serta kredensial login."
      >
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-accent-700"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Tambah Akun
        </button>
      </PageHeader>

      {pageError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {pageError}
        </div>
      )}

      {shiftLoadError && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Daftar master shift belum bisa dimuat: {shiftLoadError}
        </div>
      )}

      {/* Search & Filter */}
      <div
        role="search"
        className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="account-search" className="sr-only">
            Cari akun terdaftar
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="account-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, nomor peserta, email, department, atau shift..."
            className={`${inputCls} pl-10`}
          />
        </div>

        <select
          aria-label="Filter role akun"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
        >
          <option value="">Semua role</option>
          <option value="hr">HR Administrator</option>
          <option value="peserta">Peserta</option>
        </select>
      </div>

      <p className="mb-2.5 text-sm text-slate-600" aria-live="polite">
        Showing <span className="font-semibold text-brand-900">{filteredAccounts.length}</span> of{' '}
        {accounts.length} registered accounts.
      </p>

      {/* Tabel List Akun Terdaftar */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">No.</th>
              <th scope="col" className="px-4 py-3 font-semibold">Employee Name</th>
              <th scope="col" className="px-4 py-3 font-semibold">Dept &amp; Shift</th>
              <th scope="col" className="px-4 py-3 font-semibold">Email</th>
              <th scope="col" className="px-4 py-3 font-semibold">Password</th>
              <th scope="col" className="px-4 py-3 font-semibold">Role</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  Memuat daftar akun...
                </td>
              </tr>
            ) : filteredAccounts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-600">
                  Tidak ada akun terdaftar yang cocok dengan pencarian.
                </td>
              </tr>
            ) : (
              filteredAccounts.map((account, index) => {
                const isVisible = !!visiblePasswords[account.id];
                const isCopied = copiedId === account.id;
                const hasPlainPassword = Boolean(account.password);

                return (
                  <tr key={account.id} className="transition-colors duration-150 hover:bg-accent-50/40">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{index + 1}</td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="block font-semibold text-accent-700">
                        {account.employeeName}
                      </span>
                      {account.employeeNo && (
                        <span className="block font-mono text-xs text-slate-500">
                          {account.employeeNo}
                          {account.role === 'peserta' && account.employmentType && (
                            <span className="font-sans text-slate-400">
                              {' '}· {account.employmentType}
                            </span>
                          )}
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-800">
                        {account.department || <span className="italic text-slate-400">Belum dipilih</span>}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                        <span className="font-sans font-semibold text-slate-500">N:</span>{' '}
                        {account.shiftName
                          ? `${account.shiftName} (${account.shiftIn}–${account.shiftOut})`
                          : '-'}
                      </div>
                      <div className="font-mono text-[11px] text-amber-700">
                        <span className="font-sans font-semibold text-amber-600">RM:</span>{' '}
                        {account.ramadhanShiftName ? (
                          `${account.ramadhanShiftName} (${account.ramadhanShiftIn}–${account.ramadhanShiftOut})`
                        ) : (
                          <span className="font-sans italic text-slate-400">Belum dipilih</span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                      {account.email}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      {hasPlainPassword ? (
                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                          <span className="min-w-[120px] font-mono text-xs text-slate-800">
                            {isVisible ? account.password : '••••••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRowPassword(account.id)}
                            title={isVisible ? 'Sembunyikan password' : 'Tampilkan password'}
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                          >
                            {isVisible ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyPassword(account.id, account.password)}
                            title="Salin password"
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-accent-700"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs italic text-slate-400">
                          Terenkripsi (klik Edit untuk atur ulang)
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          account.role === 'hr'
                            ? 'bg-brand-50 text-brand-800'
                            : 'bg-accent-50 text-accent-700'
                        }`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {ROLE_LABELS[account.role] || account.role}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(account)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(account)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Akun */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-brand-900">
                  {editingAccount ? 'Edit Akun Pengguna' : 'Tambah Akun Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Hubungkan Employee Name dengan department, jadwal shift, dan kredensial login.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              {employees.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Pilih dari Peserta Directory (Opsional)
                  </label>
                  <select
                    value={formData.employeeId}
                    onChange={(e) => handleSelectEmployee(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">-- Buat Employee Number baru otomatis --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employeeNo} — {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Employee Number
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700">
                    <Hash className="h-3 w-3" aria-hidden="true" />
                    Otomatis
                  </span>
                </div>
                <input
                  type="text"
                  value={formData.employeeNo}
                  readOnly
                  className={`${inputCls} cursor-not-allowed bg-slate-50 font-mono font-semibold text-brand-900`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Employee Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.employeeName}
                  onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                  placeholder="Contoh: Budi Santoso"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="nama@yahata.co.id"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Password {!editingAccount && <span className="text-red-500">*</span>}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
                  >
                    <KeyRound className="h-3 w-3" aria-hidden="true" />
                    Generate Otomatis
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showModalPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={
                      editingAccount ? 'Biarkan jika tidak ingin diubah' : 'Minimal 6 karakter'
                    }
                    className={`${inputCls} pr-10 font-mono`}
                    required={!editingAccount}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showModalPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className={showEmploymentTypeField ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : ''}>
                <div>
                  <label
                    htmlFor="account-role"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Role
                  </label>
                  <select
                    id="account-role"
                    value={formData.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className={inputCls}
                  >
                    <option value="peserta">Peserta</option>
                    <option value="hr">HR Administrator</option>
                  </select>
                </div>

                {showEmploymentTypeField && (
                  <div>
                    <label
                      htmlFor="account-employment-type"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Tipe Peserta {!isHrRole && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      id="account-employment-type"
                      value={isHrRole ? '' : formData.employmentType}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, employmentType: e.target.value }))
                      }
                      disabled={isHrRole}
                      required={!isHrRole}
                      className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-300`}
                    >
                      {isHrRole ? (
                        <option value="">Tidak berlaku untuk HR</option>
                      ) : (
                        EMPLOYMENT_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))
                      )}
                    </select>
                    {isHrRole && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Dinonaktifkan untuk role HR Administrator.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Department */}
              <div>
                <label
                  htmlFor="account-department"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Department {needsOrgAndShifts && <span className="text-red-500">*</span>}
                </label>
                <select
                  id="account-department"
                  value={formData.department}
                  onChange={(e) => setFormData((prev) => ({ ...prev, department: e.target.value }))}
                  required={needsOrgAndShifts}
                  className={inputCls}
                >
                  <option value="">-- Pilih Department --</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                {hasLegacyDepartment && !formData.department && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Saat ini: <span className="font-semibold">{currentEmployeeMeta.department}</span>.
                    Biarkan kosong untuk mempertahankan, atau pilih opsi baru di atas.
                  </p>
                )}
              </div>

              {/* Shift Normal & Shift Ramadhan (2 dropdown terpisah) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="account-shift-normal"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Shift Normal {needsOrgAndShifts && <span className="text-red-500">*</span>}
                  </label>
                  <select
                    id="account-shift-normal"
                    value={formData.shiftId}
                    onChange={(e) => setFormData((prev) => ({ ...prev, shiftId: e.target.value }))}
                    required={needsOrgAndShifts}
                    className={inputCls}
                  >
                    <option value="">-- Pilih Shift Normal --</option>
                    {shifts.normal.map((shift) => (
                      <option key={shift.id} value={String(shift.id)}>
                        {formatShiftOption(shift)}
                      </option>
                    ))}
                  </select>
                  {hasLegacyNormalShift && !formData.shiftId && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Saat ini: <span className="font-semibold">{currentEmployeeMeta.shiftName}</span>
                      {currentEmployeeMeta.shiftIn
                        ? ` (${currentEmployeeMeta.shiftIn}–${currentEmployeeMeta.shiftOut})`
                        : ''}
                      . Pilih ulang untuk mengganti.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="account-shift-ramadhan"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Shift Ramadhan {needsOrgAndShifts && <span className="text-red-500">*</span>}
                  </label>
                  <select
                    id="account-shift-ramadhan"
                    value={formData.ramadhanShiftId}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, ramadhanShiftId: e.target.value }))
                    }
                    required={needsOrgAndShifts}
                    className={inputCls}
                  >
                    <option value="">-- Pilih Shift Ramadhan --</option>
                    {shifts.ramadhan.map((shift) => (
                      <option key={shift.id} value={String(shift.id)}>
                        {formatShiftOption(shift)}
                      </option>
                    ))}
                  </select>
                  {hasLegacyRamadhanShift && !formData.ramadhanShiftId && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Saat ini:{' '}
                      <span className="font-semibold">{currentEmployeeMeta.ramadhanShiftName}</span>
                      . Pilih ulang untuk mengganti.
                    </p>
                  )}
                  {isHrRole && isNewRecord && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Opsional untuk HR; kosongkan untuk memakai shift default.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800 disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingAccount
                      ? 'Simpan Perubahan'
                      : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}