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
import { accountApi, USE_MOCK } from '../../services/api';

const EMPLOYMENT_TYPES = ['Magang', 'Outsourcing', 'Driver'];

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

export default function AccountSettings({ employees = [] }) {
  const [accounts, setAccounts] = useState(() => (USE_MOCK ? MOCK_ACCOUNTS : []));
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
  const showEmploymentTypeField = !editingAccount && !formData.employeeId;
  const needsEmploymentType = showEmploymentTypeField && !isHrRole;

  const autoEmployeeNo = useMemo(
    () => serverNextEmployeeNo || computeNextEmployeeNo(employees, accounts),
    [serverNextEmployeeNo, employees, accounts]
  );

  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;
    setLoading(true);
    accountApi
      .list()
      .then((res) => {
        if (active) {
          setAccounts(res.data || []);
          if (res.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
          setPageError('');
        }
      })
      .catch((err) => {
        if (active) setPageError(err.message || 'Gagal memuat daftar akun.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
    setEditingAccount(account);
    setFormData({
      employeeId: account.employeeId ? String(account.employeeId) : '',
      employeeNo: account.employeeNo || '-',
      employeeName: account.employeeName || '',
      email: account.email || '',
      password: account.password || '',
      role: account.role || 'peserta',
      employmentType: account.role === 'hr' ? '' : account.employmentType || '',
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
      setFormData((prev) => ({
        ...prev,
        employeeId: String(emp.id),
        employeeNo: emp.employeeNo || autoEmployeeNo,
        employeeName: emp.name || prev.employeeName,
        email: emp.email || prev.email,
        role: 'peserta',
        employmentType: emp.employmentType || 'Magang',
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

    const payload = {
      employeeId: formData.employeeId ? Number(formData.employeeId) : null,
      employeeNo: formData.employeeNo || autoEmployeeNo,
      employeeName: formData.employeeName.trim(),
      email: formData.email.trim(),
      password: formData.password.trim(),
      role: formData.role,
      employmentType: needsEmploymentType ? formData.employmentType : null,
    };

    if (USE_MOCK) {
      if (editingAccount) {
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.id === editingAccount.id
              ? {
                  ...acc,
                  ...payload,
                  employmentType: payload.role === 'hr' ? null : acc.employmentType,
                  password: payload.password || acc.password,
                }
              : acc
          )
        );
      } else {
        setAccounts((prev) => [{ id: Date.now(), ...payload }, ...prev]);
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
        (acc.email || '').toLowerCase().includes(q);
      const matchRole = !roleFilter || acc.role === roleFilter;
      return matchText && matchRole;
    });
  }, [accounts, searchQuery, roleFilter]);

  return (
    <>
      <PageHeader
        title="Account Settings"
        description="Kelola daftar akun terdaftar, Employee Name, kredensial email & password, serta hak akses pengguna."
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
            placeholder="Cari employee name, employee no, atau email..."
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
              <th scope="col" className="px-4 py-3 font-semibold">Email</th>
              <th scope="col" className="px-4 py-3 font-semibold">Password</th>
              <th scope="col" className="px-4 py-3 font-semibold">Role</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  Memuat daftar akun...
                </td>
              </tr>
            ) : filteredAccounts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-600">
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
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-brand-900">
                  {editingAccount ? 'Edit Akun Pengguna' : 'Tambah Akun Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Hubungkan Employee Name dengan kredensial email dan password login.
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