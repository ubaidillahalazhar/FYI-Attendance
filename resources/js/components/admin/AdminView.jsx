import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Download,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  LogOut,
  CalendarOff,
  Clock4,
  RotateCcw,
  Loader2,
  RefreshCw,
  ChevronDown,
  Check,
  X,
  ShieldCheck,
} from 'lucide-react';
import AdminSidebar, { NAV_ITEMS } from './AdminSidebar';
import AttendanceTable from './AttendanceTable';
import EditAttendanceModal from './EditAttendanceModal';
import DeleteAttendanceModal from './DeleteAttendanceModal';
import EmployeeProfileDrawer from './EmployeeProfileDrawer';
import OvertimeApprovals from './OvertimeApprovals';
import LeaveApprovals from './LeaveApprovals';
import GeofenceZonePage from './GeofenceZonePage';
import AccountSettings from './AccountSettings';
import StatusBadge from '../common/StatusBadge';
import PageHeader from '../common/PageHeader';
import { exportAttendanceToExcel } from '../../utils/exportExcel';
import { attendanceApi, shiftApi, USE_MOCK } from '../../services/api';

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
const ROLE_LABELS = {
  hr: 'HR Administrator',
  peserta: 'Peserta',
};
const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);

// Deep link: #employees, #overtime, #leaves, ... so refresh and Back keep the section.
const pageFromHash = () => {
  const id = window.location.hash.slice(1);
  return NAV_ITEMS.some((item) => item.id === id) ? id : 'report';
};

const inputCls =
  'h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 transition-colors duration-200 hover:border-slate-400 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20';

const formatDisplayDate = (iso) => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const normalizeShiftName = (name) => String(name || '').trim().toLowerCase();

function getShiftFilterKey(shift) {
  if (!shift) return '';
  if (shift.id !== null && shift.id !== undefined && shift.id !== '') {
    return `id:${shift.id}`;
  }
  const normalized = normalizeShiftName(shift.name);
  return normalized ? `name:${normalized}` : '';
}

function formatShiftFilterLabel(shift) {
  const time = shift?.shiftIn && shift?.shiftOut ? ` (${shift.shiftIn}–${shift.shiftOut})` : '';
  return `${shift?.name || 'Shift'}${time}`;
}

function getShiftObjectEntries(entity, category) {
  if (!entity) return { objects: [], rawIds: [] };
  const objKey = category === 'normal' ? 'normalShifts' : 'ramadhanShifts';
  const arrayKey = category === 'normal' ? 'normalShiftIds' : 'ramadhanShiftIds';
  const idKey = category === 'normal' ? 'shiftId' : 'ramadhanShiftId';
  const nameKey = category === 'normal' ? 'shiftName' : 'ramadhanShiftName';
  const codeKey = category === 'normal' ? 'shiftCode' : 'ramadhanShiftCode';

  if (Array.isArray(entity[objKey]) && entity[objKey].length > 0) {
    return { objects: entity[objKey], rawIds: [] };
  }
  if (Array.isArray(entity[arrayKey]) && entity[arrayKey].length > 0) {
    return { objects: [], rawIds: entity[arrayKey].map(String) };
  }
  if (entity[idKey] !== null && entity[idKey] !== undefined && entity[idKey] !== '') {
    return {
      objects: [
        {
          id: entity[idKey],
          name: entity[nameKey] || '',
          code: entity[codeKey] || '',
        },
      ],
      rawIds: [],
    };
  }
  if (entity[nameKey]) {
    return {
      objects: [
        {
          id: null,
          name: entity[nameKey],
          code: entity[codeKey] || '',
        },
      ],
      rawIds: [],
    };
  }
  return { objects: [], rawIds: [] };
}

function RoleBadge({ role }) {
  const normalized = String(role || '').trim().toLowerCase();
  if (!normalized) {
    return <span className="text-xs italic text-slate-400">Belum terhubung</span>;
  }

  const tone =
    normalized === 'hr'
      ? 'bg-brand-50 text-brand-800'
      : normalized === 'peserta'
        ? 'bg-accent-50 text-accent-700'
        : 'bg-slate-100 text-slate-700';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      {ROLE_LABELS[normalized] || role}
    </span>
  );
}

function KpiCard({ label, value, hint, icon: Icon, tone, className = '' }) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-600">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone.bg}`}>
          <Icon className={`h-4 w-4 ${tone.fg}`} aria-hidden="true" />
        </span>
      </div>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${tone.value}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function SearchField({ id, label, value, onChange, placeholder }) {
  return (
    <div className="relative min-w-[220px] flex-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputCls} w-full pl-10`}
      />
    </div>
  );
}

function ShiftFilterCombobox({
  id,
  label,
  groups = [],
  selectedValues = [],
  onChange,
  placeholder = 'Semua shift',
  loading = false,
  loadError = '',
  onRetry,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const allOptions = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const selectedItems = useMemo(
    () =>
      selectedValues
        .map((val) => allOptions.find((opt) => opt.value === val))
        .filter(Boolean),
    [selectedValues, allOptions]
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups.filter((group) => group.items.length > 0);
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          `${item.name || ''} ${item.code || ''} ${item.shiftIn || ''} ${item.shiftOut || ''} ${item.hint || ''} ${group.label || ''}`
            .toLowerCase()
            .includes(q)
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, query]);

  const totalFilteredOptions = useMemo(
    () => filteredGroups.reduce((acc, group) => acc + group.items.length, 0),
    [filteredGroups]
  );

  const count = selectedValues.length;

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [open]);

  const toggleOption = (val) => {
    if (selectedSet.has(val)) {
      onChange(selectedValues.filter((item) => item !== val));
      return;
    }
    onChange([...selectedValues, val]);
  };

  const removeOption = (e, val) => {
    e.stopPropagation();
    onChange(selectedValues.filter((item) => item !== val));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
    }
  };

  const triggerBorder = open
    ? 'border-accent-600 ring-2 ring-accent-600/20'
    : count > 0
      ? 'border-accent-400 hover:border-accent-500'
      : 'border-slate-300 hover:border-slate-400';

  return (
    <div ref={containerRef} onKeyDown={handleKeyDown} className="relative">
      <div className="mb-1 flex h-4 items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
        >
          {label}
        </label>
        {count > 0 && (
          <span className="rounded-md bg-accent-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-accent-800">
            {count} dipilih
          </span>
        )}
      </div>

      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-1.5 text-left text-sm transition-colors duration-200 focus:outline-none ${triggerBorder}`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {selectedItems.length === 0 ? (
            <span className="truncate text-slate-800">{placeholder}</span>
          ) : (
            selectedItems.map((item) => (
              <span
                key={item.value}
                title={item.label}
                className="inline-flex max-w-full items-center gap-1 rounded-lg border border-accent-200 bg-accent-50 px-2 py-0.5 text-xs font-semibold text-accent-800"
              >
                <span className="truncate">{item.name}</span>
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Hapus filter ${item.name}`}
                  onClick={(e) => removeOption(e, item.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      removeOption(e, item.value);
                    }
                  }}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-accent-600 hover:bg-accent-200/70 hover:text-accent-900"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </span>
              </span>
            ))
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180 text-accent-600' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-full min-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-[320px]">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, kode, atau jam shift..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 focus:border-accent-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              />
            </div>
          </div>

          {!loading && loadError && (
            <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <span className="min-w-0 truncate">Gagal memuat shift: {loadError}</span>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Muat Ulang
                </button>
              )}
            </div>
          )}

          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto">
            {loading ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500">
                Memuat daftar shift...
              </li>
            ) : totalFilteredOptions === 0 ? (
              <li className="space-y-2 px-3 py-4 text-center text-xs text-slate-500">
                <p>
                  {allOptions.length === 0
                    ? 'Belum ada master shift aktif di server.'
                    : 'Tidak ada shift yang cocok dengan pencarian.'}
                </p>
                {allOptions.length === 0 && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Muat Ulang
                  </button>
                )}
              </li>
            ) : (
              filteredGroups.map((group) => (
                <li key={group.label} role="presentation">
                  <div className="sticky top-0 z-10 border-y border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 first:border-t-0">
                    {group.label}
                  </div>
                  <ul role="group" aria-label={group.label} className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const isSelected = selectedSet.has(item.value);
                      return (
                        <li key={item.value}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => toggleOption(item.value)}
                            className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-accent-50/70 text-brand-900'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                isSelected
                                  ? 'border-accent-600 bg-accent-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && (
                                <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-800">{item.name}</span>
                                {item.code && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                    {item.code}
                                  </span>
                                )}
                              </div>
                              {item.shiftIn && item.shiftOut ? (
                                <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                                  {item.shiftIn}–{item.shiftOut}
                                </div>
                              ) : (
                                item.hint && (
                                  <div className="mt-0.5 text-[11px] text-slate-400">
                                    {item.hint}
                                  </div>
                                )
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))
            )}
          </ul>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>{count > 0 ? `${count} shift dipilih.` : 'Semua shift ditampilkan.'}</span>
            <div className="flex items-center gap-2.5">
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="font-semibold text-red-600 hover:text-red-700"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                }}
                className="font-semibold text-accent-700 hover:text-accent-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const pct = (n, total, label = 'records') =>
  total ? `${Math.round((n / total) * 100)}% of ${label}` : '—';

export default function AdminView({
  employees,
  records,
  leaveRequests = [],
  geofenceZones = null,
  onUpdateLeaveStatus,
  onRefreshLeaveRequests,
  onRefreshRecords,
  onRefreshGeofenceZones,
  onShowToast,
}) {
  const [page, setPage] = useState(pageFromHash);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [shiftFilters, setShiftFilters] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [shifts, setShifts] = useState({ normal: [], ramadhan: [] });
  const [shiftLoading, setShiftLoading] = useState(!USE_MOCK);
  const [shiftLoadError, setShiftLoadError] = useState('');
  const [shiftRetryTick, setShiftRetryTick] = useState(0);

  const [dateFilteredRecords, setDateFilteredRecords] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportRetryTick, setReportRetryTick] = useState(0);
  const reportRequestIdRef = useRef(0);

  const [exporting, setExporting] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);

  const [peopleQuery, setPeopleQuery] = useState('');
  const [peopleRole, setPeopleRole] = useState('');
  const [peopleType, setPeopleType] = useState('');
  const [peopleDepartment, setPeopleDepartment] = useState('');
  const [peopleShifts, setPeopleShifts] = useState([]);

  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const search = useDeferredValue(searchQuery.trim().toLowerCase());
  const peopleSearch = useDeferredValue(peopleQuery.trim().toLowerCase());
  const hasDateFilter = Boolean(startDate || endDate);

  const closeDrawer = useCallback(() => setSelectedEmployeeId(null), []);
  const closeEditModal = useCallback(() => setEditTarget(null), []);
  const closeDeleteModal = useCallback(() => setDeleteTarget(null), []);

  // Muat master shift aktif untuk pengelompokan opsi filter Shift (Normal / Ramadhan)
  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;
    setShiftLoading(true);

    shiftApi
      .list()
      .then((payload = {}) => {
        if (!active) return;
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
      })
      .catch((err) => {
        if (!active) return;
        setShiftLoadError(err?.message || 'Gagal memuat master shift aktif.');
      })
      .finally(() => {
        if (active) setShiftLoading(false);
      });

    return () => {
      active = false;
    };
  }, [shiftRetryTick]);

  // Hybrid: saat rentang tanggal dipilih, tarik data dari backend; jika kosong, pakai records utama
  useEffect(() => {
    if (!hasDateFilter) {
      reportRequestIdRef.current += 1;
      setDateFilteredRecords(null);
      setReportLoading(false);
      setReportError('');
      return;
    }

    if (USE_MOCK) {
      setDateFilteredRecords(null);
      setReportLoading(false);
      setReportError('');
      return;
    }

    let active = true;
    const reqId = reportRequestIdRef.current + 1;
    reportRequestIdRef.current = reqId;
    setReportLoading(true);
    setReportError('');

    attendanceApi
      .fetchAdminReport({ startDate, endDate })
      .then((res) => {
        if (!active || reportRequestIdRef.current !== reqId) return;
        setDateFilteredRecords(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active || reportRequestIdRef.current !== reqId) return;
        setDateFilteredRecords([]);
        setReportError(
          err?.message || 'Gagal memuat laporan absensi untuk rentang tanggal tersebut.'
        );
      })
      .finally(() => {
        if (active && reportRequestIdRef.current === reqId) {
          setReportLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [hasDateFilter, startDate, endDate, records, reportRetryTick]);

  const handleRoleFilterChange = (nextRole) => {
    setRoleFilter(nextRole);
    if (nextRole === 'hr') {
      setSelectedType('');
    }
  };

  const handlePeopleRoleChange = (nextRole) => {
    setPeopleRole(nextRole);
    if (nextRole === 'hr') {
      setPeopleType('');
    }
  };

  const handleStartDateChange = (val) => {
    setStartDate(val);
    if (val && endDate && val > endDate) {
      setEndDate(val);
    }
  };

  const handleEndDateChange = (val) => {
    setEndDate(val);
    if (val && startDate && val < startDate) {
      setStartDate(val);
    }
  };

  const openEditRecord = useCallback(
    (record) => {
      const emp = employees.find((e) => e.id === record.employeeId) || {
        id: record.employeeId,
        name: record.employeeName,
        employeeNo: record.employeeNo,
        shiftName: record.shiftName,
        shiftIn: record.shiftIn,
        shiftOut: record.shiftOut,
      };
      setEditTarget({ mode: 'edit', record, employee: emp });
    },
    [employees]
  );

  const openCreateAdjustment = useCallback((employee) => {
    setEditTarget({ mode: 'create', record: null, employee });
  }, []);

  const handleAdjustmentSaved = useCallback(
    async (_updatedRecord, message) => {
      setEditTarget(null);
      if (onRefreshRecords) {
        try {
          await onRefreshRecords();
        } catch (err) {
          if (onShowToast) {
            onShowToast(
              `Koreksi tersimpan, tetapi gagal memuat ulang laporan: ${err.message}`,
              'error'
            );
          }
          return;
        }
      }
      if (onShowToast) {
        onShowToast(
          message || 'Jam presensi berhasil dikoreksi dan dicatat pada riwayat audit.',
          'success',
          5000
        );
      }
    },
    [onRefreshRecords, onShowToast]
  );

  const openDeleteRecord = useCallback((record) => setDeleteTarget(record), []);

  const handleRecordDeleted = useCallback(
    async (_deletedRecord, message) => {
      setDeleteTarget(null);
      if (onRefreshRecords) {
        try {
          await onRefreshRecords();
        } catch (err) {
          if (onShowToast) {
            onShowToast(
              `Presensi terhapus, tetapi gagal memuat ulang laporan: ${err.message}`,
              'error'
            );
          }
          return;
        }
      }
      if (onShowToast) {
        onShowToast(
          message || 'Data presensi berhasil dihapus dan tercatat pada log audit.',
          'success',
          5000
        );
      }
    },
    [onRefreshRecords, onShowToast]
  );

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (id) => {
    window.location.hash = id; // hashchange updates `page`
    window.scrollTo({ top: 0 });
  };

  const employeeById = useMemo(
    () => new Map(employees.map((e) => [String(e.id), e])),
    [employees]
  );

  const shiftLookup = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    const metaById = new Map();

    const register = (s) => {
      const key = getShiftFilterKey(s);
      if (!key) return;
      if (s.id !== null && s.id !== undefined && s.id !== '') {
        byId.set(String(s.id), key);
        metaById.set(String(s.id), s);
      }
      const normName = normalizeShiftName(s.name);
      if (normName && !byName.has(normName)) {
        byName.set(normName, key);
      }
    };

    shifts.normal.forEach(register);
    shifts.ramadhan.forEach(register);

    return { byId, byName, metaById };
  }, [shifts.normal, shifts.ramadhan]);

  const resolveShiftKey = useCallback(
    (shift) => {
      if (!shift) return '';
      if (shift.id !== null && shift.id !== undefined && shift.id !== '') {
        const hit = shiftLookup.byId.get(String(shift.id));
        if (hit) return hit;
        return `id:${shift.id}`;
      }

      const normName = normalizeShiftName(shift.name);
      if (!normName) return '';

      const hitByName = shiftLookup.byName.get(normName);
      if (hitByName) return hitByName;

      return `name:${normName}`;
    },
    [shiftLookup]
  );

  const resolveRecordShiftKey = useCallback(
    (rec) => resolveShiftKey({ id: rec.shiftId, name: rec.shiftName }),
    [resolveShiftKey]
  );

  const resolveEmployeeCategoryShifts = useCallback(
    (emp, category) => {
      const { objects, rawIds } = getShiftObjectEntries(emp, category);
      if (objects.length > 0) {
        return {
          keys: objects.map(resolveShiftKey).filter(Boolean),
          searchText: objects
            .map((s) => `${s.name || ''} ${s.code || ''}`)
            .join(' '),
        };
      }
      if (rawIds.length > 0) {
        return {
          keys: rawIds
            .map((id) => shiftLookup.byId.get(id) || `id:${id}`)
            .filter(Boolean),
          searchText: rawIds
            .map((id) => {
              const meta = shiftLookup.metaById.get(id);
              return meta ? `${meta.name || ''} ${meta.code || ''}` : '';
            })
            .join(' '),
        };
      }
      return { keys: [], searchText: '' };
    },
    [resolveShiftKey, shiftLookup]
  );

  const pendingLeavesCount = useMemo(
    () => leaveRequests.filter((r) => r.status === 'Pending').length,
    [leaveRequests]
  );

  const baseReportRecords = useMemo(() => {
    if (!hasDateFilter) return records;
    if (USE_MOCK) {
      return records.filter((rec) => {
        const recDate = String(rec.date || '').slice(0, 10);
        const matchStart = !startDate || (recDate && recDate >= startDate);
        const matchEnd = !endDate || (recDate && recDate <= endDate);
        return matchStart && matchEnd;
      });
    }
    return dateFilteredRecords ?? [];
  }, [hasDateFilter, records, dateFilteredRecords, startDate, endDate]);

  const enrichedRecords = useMemo(
    () =>
      baseReportRecords.map((rec) => {
        const emp = employeeById.get(String(rec.employeeId)) || null;
        const rawRole = rec.role || emp?.role || '';
        const role = rawRole ? String(rawRole).trim().toLowerCase() : '';
        const employmentType =
          role === 'hr' ? '' : String(rec.employmentType || emp?.employmentType || '').trim();
        const department = String(rec.department || emp?.department || '').trim();
        const email = String(rec.email || emp?.email || '').trim();
        const position = String(rec.position || emp?.position || '').trim();
        const shiftKey = resolveRecordShiftKey(rec);

        return {
          rec,
          role,
          employmentType,
          department,
          email,
          position,
          shiftKey,
        };
      }),
    [baseReportRecords, employeeById, resolveRecordShiftKey]
  );

  const hasUnlinkedRole = useMemo(
    () => enrichedRecords.some((item) => !item.role),
    [enrichedRecords]
  );

  const employmentTypeOptions = useMemo(() => {
    const list = [...EMPLOYMENT_TYPES];
    const existing = new Set(list);

    for (const item of enrichedRecords) {
      if (item.role === 'hr') continue;
      if (item.employmentType && !existing.has(item.employmentType)) {
        existing.add(item.employmentType);
        list.push(item.employmentType);
      }
    }

    return list;
  }, [enrichedRecords]);

  const { shiftFilterGroups, shiftLabelMap } = useMemo(() => {
    const labelMap = new Map();

    const toItem = (s) => {
      const value = getShiftFilterKey(s);
      const label = formatShiftFilterLabel(s);
      labelMap.set(value, label);
      return {
        value,
        name: s.name || 'Shift',
        code: s.code || '',
        shiftIn: s.shiftIn || '',
        shiftOut: s.shiftOut || '',
        label,
      };
    };

    const groups = [];
    const normalItems = shifts.normal.map(toItem);
    if (normalItems.length > 0) {
      groups.push({ label: 'Shift Normal', items: normalItems });
    }

    const ramadhanItems = shifts.ramadhan.map(toItem);
    if (ramadhanItems.length > 0) {
      groups.push({ label: 'Shift Ramadhan', items: ramadhanItems });
    }

    labelMap.set('__none__', 'Belum ada shift');
    groups.push({
      label: 'Status',
      items: [
        {
          value: '__none__',
          name: 'Belum ada shift',
          code: '',
          shiftIn: '',
          shiftOut: '',
          label: 'Belum ada shift',
          hint: 'Log presensi tanpa data shift',
        },
      ],
    });

    return {
      shiftFilterGroups: groups,
      shiftLabelMap: labelMap,
    };
  }, [shifts.normal, shifts.ramadhan]);

  const shiftFilterSet = useMemo(() => new Set(shiftFilters), [shiftFilters]);

  const filteredRecords = useMemo(
    () =>
      enrichedRecords
        .filter(({ rec, role, employmentType, department, email, position, shiftKey }) => {
          const matchSearch =
            !search ||
            (rec.employeeName || '').toLowerCase().includes(search) ||
            (rec.employeeNo || '').toLowerCase().includes(search) ||
            email.toLowerCase().includes(search) ||
            position.toLowerCase().includes(search) ||
            department.toLowerCase().includes(search) ||
            employmentType.toLowerCase().includes(search) ||
            (rec.shiftName || '').toLowerCase().includes(search);

          const matchRole =
            !roleFilter || (roleFilter === '__none__' ? !role : role === roleFilter);

          const matchType =
            !selectedType ||
            roleFilter === 'hr' ||
            (selectedType === '__none__'
              ? role !== 'hr' && !employmentType
              : role !== 'hr' && employmentType === selectedType);

          const matchDepartment =
            !departmentFilter ||
            (departmentFilter === '__none__'
              ? !department
              : department === departmentFilter);

          const matchShift =
            shiftFilterSet.size === 0 ||
            (shiftFilterSet.has('__none__') && !shiftKey) ||
            (Boolean(shiftKey) && shiftFilterSet.has(shiftKey));

          return matchSearch && matchRole && matchType && matchDepartment && matchShift;
        })
        .map((item) => item.rec),
    [enrichedRecords, search, roleFilter, selectedType, departmentFilter, shiftFilterSet]
  );

  const dateRangeLabel = useMemo(() => {
    if (startDate && endDate) {
      return startDate === endDate
        ? formatDisplayDate(startDate)
        : `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
    }
    if (startDate) return `Mulai ${formatDisplayDate(startDate)}`;
    if (endDate) return `Sampai ${formatDisplayDate(endDate)}`;
    return '';
  }, [startDate, endDate]);

  // Enrichment & filter Peserta Directory (seragam dengan Account Settings)
  const enrichedPeople = useMemo(
    () =>
      employees.map((emp) => {
        const rawRole = emp?.role || '';
        const role = rawRole ? String(rawRole).trim().toLowerCase() : '';
        const employmentType =
          role === 'hr' ? '' : String(emp?.employmentType || '').trim();
        const department = String(emp?.department || '').trim();
        const email = String(emp?.email || '').trim();
        const position = String(emp?.position || '').trim();
        const normal = resolveEmployeeCategoryShifts(emp, 'normal');
        const ramadhan = resolveEmployeeCategoryShifts(emp, 'ramadhan');

        return {
          emp,
          role,
          employmentType,
          department,
          email,
          position,
          normalKeys: normal.keys,
          ramadhanKeys: ramadhan.keys,
          shiftSearchText: `${normal.searchText} ${ramadhan.searchText}`.trim(),
        };
      }),
    [employees, resolveEmployeeCategoryShifts]
  );

  const hasUnlinkedPeopleRole = useMemo(
    () => enrichedPeople.some((item) => !item.role),
    [enrichedPeople]
  );

  const peopleEmploymentTypeOptions = useMemo(() => {
    const list = [...EMPLOYMENT_TYPES];
    const existing = new Set(list);

    for (const item of enrichedPeople) {
      if (item.role === 'hr') continue;
      if (item.employmentType && !existing.has(item.employmentType)) {
        existing.add(item.employmentType);
        list.push(item.employmentType);
      }
    }

    return list;
  }, [enrichedPeople]);

  const peopleShiftFilterGroups = useMemo(() => {
    const toItem = (s) => ({
      value: getShiftFilterKey(s),
      name: s.name || 'Shift',
      code: s.code || '',
      shiftIn: s.shiftIn || '',
      shiftOut: s.shiftOut || '',
      label: formatShiftFilterLabel(s),
    });

    const groups = [];
    const normalItems = shifts.normal.map(toItem);
    if (normalItems.length > 0) {
      groups.push({ label: 'Shift Normal', items: normalItems });
    }

    const ramadhanItems = shifts.ramadhan.map(toItem);
    if (ramadhanItems.length > 0) {
      groups.push({ label: 'Shift Ramadhan', items: ramadhanItems });
    }

    groups.push({
      label: 'Status',
      items: [
        {
          value: '__none__',
          name: 'Belum dipilih',
          code: '',
          shiftIn: '',
          shiftOut: '',
          label: 'Belum dipilih',
          hint: 'Belum memiliki shift normal & Ramadhan',
        },
        {
          value: '__no_ramadhan__',
          name: 'Ramadhan belum dipilih',
          code: '',
          shiftIn: '',
          shiftOut: '',
          label: 'Ramadhan belum dipilih',
          hint: 'Belum memiliki shift Ramadhan',
        },
      ],
    });

    return groups;
  }, [shifts.normal, shifts.ramadhan]);

  const peopleShiftFilterSet = useMemo(() => new Set(peopleShifts), [peopleShifts]);

  const filteredPeople = useMemo(
    () =>
      enrichedPeople
        .filter(
          ({
            emp,
            role,
            employmentType,
            department,
            email,
            position,
            normalKeys,
            ramadhanKeys,
            shiftSearchText,
          }) => {
            const matchText =
              !peopleSearch ||
              (emp.name || '').toLowerCase().includes(peopleSearch) ||
              (emp.employeeNo || '').toLowerCase().includes(peopleSearch) ||
              email.toLowerCase().includes(peopleSearch) ||
              position.toLowerCase().includes(peopleSearch) ||
              department.toLowerCase().includes(peopleSearch) ||
              employmentType.toLowerCase().includes(peopleSearch) ||
              shiftSearchText.toLowerCase().includes(peopleSearch);

            const matchRole =
              !peopleRole || (peopleRole === '__none__' ? !role : role === peopleRole);

            const matchType =
              !peopleType ||
              peopleRole === 'hr' ||
              (peopleType === '__none__'
                ? role !== 'hr' && !employmentType
                : role !== 'hr' && employmentType === peopleType);

            const matchDepartment =
              !peopleDepartment ||
              (peopleDepartment === '__none__'
                ? !department
                : department === peopleDepartment);

            const allShiftKeys = [...normalKeys, ...ramadhanKeys];
            const matchShift =
              peopleShiftFilterSet.size === 0 ||
              (peopleShiftFilterSet.has('__none__') &&
                normalKeys.length === 0 &&
                ramadhanKeys.length === 0) ||
              (peopleShiftFilterSet.has('__no_ramadhan__') &&
                ramadhanKeys.length === 0) ||
              allShiftKeys.some((key) => peopleShiftFilterSet.has(key));

            return matchText && matchRole && matchType && matchDepartment && matchShift;
          }
        )
        .map((item) => item.emp),
    [
      enrichedPeople,
      peopleSearch,
      peopleRole,
      peopleType,
      peopleDepartment,
      peopleShiftFilterSet,
    ]
  );

  const hasPeopleFilters = Boolean(
    peopleQuery.trim() ||
      peopleRole ||
      peopleType ||
      peopleDepartment ||
      peopleShifts.length > 0
  );

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmployeeId) || null,
    [employees, selectedEmployeeId]
  );

  const selectedEmployeeRecords = useMemo(() => {
    if (!selectedEmployeeId) return [];
    return records
      .filter((r) => r.employeeId === selectedEmployeeId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [records, selectedEmployeeId]);

  const kpis = useMemo(() => {
    const total = filteredRecords.length;
    const isLeave = (r) => LEAVE_STATUSES.has(r.remark);
    const leaveCount = filteredRecords.filter(isLeave).length;
    const absentCount = filteredRecords.filter((r) => r.remark === 'Absent').length;
    const workRecords = filteredRecords.filter((r) => !isLeave(r) && r.remark !== 'Absent');
    const onTime = workRecords.filter((r) => r.minuteIn <= 0 && r.actualIn).length;
    const late = workRecords.filter((r) => r.minuteIn > 0).length;
    const earlyOut = workRecords.filter((r) => r.isEarlyOut || r.remark === 'Early Out').length;
    const otHours = filteredRecords.reduce((acc, r) => acc + Number(r.overtimeHours || 0), 0);
    return {
      total,
      workDays: workRecords.length,
      leaveCount,
      absentCount,
      onTime,
      late,
      earlyOut,
      otHours: otHours.toFixed(1),
    };
  }, [filteredRecords]);

  const hasFilters = Boolean(
    searchQuery.trim() ||
      roleFilter ||
      selectedType ||
      departmentFilter ||
      shiftFilters.length > 0 ||
      startDate ||
      endDate
  );

  const handleGlobalExport = async () => {
    if (exporting || reportLoading || filteredRecords.length === 0) return;
    setExporting(true);
    try {
      let suffix = 'all-records';
      if (startDate && endDate) {
        suffix = startDate === endDate ? startDate : `${startDate}_sd_${endDate}`;
      } else if (startDate) {
        suffix = `dari-${startDate}`;
      } else if (endDate) {
        suffix = `sampai-${endDate}`;
      }

      const filterParts = [];
      if (roleFilter) {
        filterParts.push(
          `Role: ${roleFilter === '__none__' ? 'Belum terhubung akun' : ROLE_LABELS[roleFilter] || roleFilter}`
        );
      }
      if (selectedType && roleFilter !== 'hr') {
        filterParts.push(`Tipe: ${selectedType === '__none__' ? 'Belum diatur' : selectedType}`);
      }
      if (departmentFilter) {
        filterParts.push(
          `Dept: ${departmentFilter === '__none__' ? 'Belum dipilih' : departmentFilter}`
        );
      }
      if (shiftFilters.length > 0) {
        const labels = shiftFilters.map((key) => shiftLabelMap.get(key) || key);
        filterParts.push(`Shift: ${labels.join(', ')}`);
      }
      if (searchQuery.trim()) {
        filterParts.push(`Pencarian: "${searchQuery.trim()}"`);
      }

      await exportAttendanceToExcel(filteredRecords, `absensi-report-${suffix}.xlsx`, {
        title: 'LAPORAN PRESENSI KARYAWAN (ATTENDANCE REPORT)',
        sheetName: 'Attendance Report',
        periodLabel: dateRangeLabel || 'Semua Periode',
        filterInfo:
          filterParts.length > 0
            ? filterParts.join(' · ')
            : 'Semua Role, Tipe, Department & Shift',
      });
    } catch (err) {
      if (onShowToast) {
        onShowToast(err?.message || 'Gagal mengekspor file Excel.', 'error');
      }
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setRoleFilter('');
    setSelectedType('');
    setDepartmentFilter('');
    setShiftFilters([]);
    setStartDate('');
    setEndDate('');
    setReportError('');
  };

  const resetPeopleFilters = () => {
    setPeopleQuery('');
    setPeopleRole('');
    setPeopleType('');
    setPeopleDepartment('');
    setPeopleShifts([]);
  };

  const typeCount = (t) => employees.filter((e) => e.employmentType === t).length;

  return (
    <div className="min-h-[calc(100vh-61px)] bg-surface lg:flex">
      <AdminSidebar
        page={page}
        onNavigate={navigate}
        totalEmployees={employees.length}
        totalRecords={records.length}
        pendingLeaves={pendingLeavesCount}
        geofenceZones={geofenceZones}
      />

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        {page === 'report' && (
          <>
            <PageHeader
              title="Attendance Report"
              description="Geofenced attendance, shift compliance, leave, and overtime logs."
            >
              <button
                type="button"
                onClick={handleGlobalExport}
                disabled={filteredRecords.length === 0 || exporting || reportLoading}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                {exporting ? 'Exporting...' : `Export to Excel (${filteredRecords.length})`}
              </button>
            </PageHeader>

            {reportError && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                <span>{reportError}</span>
                <button
                  type="button"
                  onClick={() => setReportRetryTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Muat Ulang
                </button>
              </div>
            )}

            {shiftLoadError && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                <span>Daftar master shift aktif gagal dimuat ({shiftLoadError}). Silakan klik Muat Ulang.</span>
                <button
                  type="button"
                  onClick={() => setShiftRetryTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Muat Ulang
                </button>
              </div>
            )}

            <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <KpiCard
                label="Total Records"
                value={kpis.total}
                hint={
                  kpis.leaveCount || kpis.absentCount
                    ? `${kpis.workDays} hadir · ${kpis.absentCount} absent`
                    : hasFilters
                      ? 'Matching current filters'
                      : 'All loaded records'
                }
                icon={ClipboardList}
                tone={{ bg: 'bg-brand-50', fg: 'text-brand-700', value: 'text-brand-900' }}
              />
              <KpiCard
                label="On Time"
                value={kpis.onTime}
                hint={pct(kpis.onTime, kpis.workDays, 'work days')}
                icon={CheckCircle2}
                tone={{ bg: 'bg-emerald-50', fg: 'text-emerald-600', value: 'text-emerald-700' }}
              />
              <KpiCard
                label="Late"
                value={kpis.late}
                hint={pct(kpis.late, kpis.workDays, 'work days')}
                icon={AlertCircle}
                tone={{ bg: 'bg-amber-50', fg: 'text-amber-600', value: 'text-amber-700' }}
              />
              <KpiCard
                label="Early Out"
                value={kpis.earlyOut}
                hint={pct(kpis.earlyOut, kpis.workDays, 'work days')}
                icon={LogOut}
                tone={{ bg: 'bg-rose-50', fg: 'text-rose-600', value: 'text-rose-700' }}
              />
              <KpiCard
                label="Izin / Sakit / Cuti"
                value={kpis.leaveCount}
                hint={
                  kpis.absentCount ? `${kpis.absentCount} Absent` : pct(kpis.leaveCount, kpis.total)
                }
                icon={CalendarOff}
                tone={{ bg: 'bg-sky-50', fg: 'text-sky-600', value: 'text-sky-700' }}
              />
              <KpiCard
                label="Approved Overtime"
                value={`${kpis.otHours} h`}
                hint="Sum of approved overtime hours"
                icon={Clock4}
                tone={{ bg: 'bg-accent-50', fg: 'text-accent-600', value: 'text-accent-700' }}
              />
            </div>

            <div
              role="search"
              className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              {/* Baris 1: Search full width */}
              <SearchField
                id="report-search"
                label="Cari nama, nomor peserta, email, posisi, department, atau shift"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari nama, nomor peserta, email, posisi, department, atau shift..."
              />

              {/* Baris 2: 4 Filter (Role, Tipe Peserta, Department, Shift Multi-Combobox) */}
              <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="report-role"
                    className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Role
                  </label>
                  <select
                    id="report-role"
                    value={roleFilter}
                    onChange={(e) => handleRoleFilterChange(e.target.value)}
                    className={`${inputCls} w-full`}
                  >
                    <option value="">Semua role</option>
                    <option value="hr">HR Administrator</option>
                    <option value="peserta">Peserta</option>
                    {hasUnlinkedRole && (
                      <option value="__none__">Belum terhubung akun</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="report-type"
                    className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Tipe Peserta
                  </label>
                  <select
                    id="report-type"
                    value={roleFilter === 'hr' ? '' : selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    disabled={roleFilter === 'hr'}
                    className={`${inputCls} w-full disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-300`}
                  >
                    <option value="">
                      {roleFilter === 'hr' ? 'Tidak berlaku (HR)' : 'Semua tipe peserta'}
                    </option>
                    {roleFilter !== 'hr' && (
                      <>
                        {employmentTypeOptions.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                        <option value="__none__">Belum diatur</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="report-department"
                    className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Department
                  </label>
                  <select
                    id="report-department"
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className={`${inputCls} w-full`}
                  >
                    <option value="">Semua department</option>
                    <optgroup label="Departemen Standar">
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Status">
                      <option value="__none__">Belum dipilih</option>
                    </optgroup>
                  </select>
                </div>

                <ShiftFilterCombobox
                  id="report-shift"
                  label="Shift"
                  groups={shiftFilterGroups}
                  selectedValues={shiftFilters}
                  onChange={setShiftFilters}
                  placeholder="Semua shift"
                  loading={shiftLoading}
                  loadError={shiftLoadError}
                  onRetry={() => setShiftRetryTick((t) => t + 1)}
                />
              </div>

              {/* Baris 3: Rentang Tanggal (backend) + Tombol Reset */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="report-start-date"
                    className="whitespace-nowrap text-xs font-semibold text-slate-600"
                  >
                    Dari
                  </label>
                  <input
                    id="report-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="report-end-date"
                    className="whitespace-nowrap text-xs font-semibold text-slate-600"
                  >
                    Sampai
                  </label>
                  <input
                    id="report-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => handleEndDateChange(e.target.value)}
                    className={inputCls}
                  />
                </div>

                {reportLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Memuat data tanggal...
                  </span>
                )}

                <button
                  type="button"
                  onClick={resetFilters}
                  disabled={!hasFilters}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors duration-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 sm:ml-auto"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            <p className="mb-2.5 text-sm text-slate-600" aria-live="polite">
              Showing{' '}
              <span className="font-semibold text-brand-900">{filteredRecords.length}</span> of{' '}
              {baseReportRecords.length} records
              {dateRangeLabel && (
                <>
                  {' '}
                  <span className="font-medium text-slate-700">({dateRangeLabel})</span>
                </>
              )}
              . Click a name to open the 1-month history.
            </p>

            <AttendanceTable
              records={filteredRecords}
              onSelectEmployee={(empId) => setSelectedEmployeeId(empId)}
              onResetFilters={hasFilters ? resetFilters : null}
              onEditRecord={openEditRecord}
              onDeleteRecord={openDeleteRecord}
            />
          </>
        )}

        {page === 'employees' && (
          <>
            <PageHeader
              title="Peserta Directory"
              description={`${employees.length} peserta · ${typeCount('Outsourcing')} Outsourcing · ${typeCount('Magang')} Magang · ${typeCount('Driver')} Driver`}
            />

            {shiftLoadError && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                <span>Daftar master shift belum bisa dimuat: {shiftLoadError}</span>
                <button
                  type="button"
                  onClick={() => setShiftRetryTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Muat Ulang
                </button>
              </div>
            )}

            {/* Search & Filter (seragam dengan Account Settings) */}
            <div
              role="search"
              className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              {/* Baris 1: Search full width */}
              <SearchField
                id="people-search"
                label="Cari nama, nomor peserta, email, posisi, department, tipe, atau shift"
                value={peopleQuery}
                onChange={setPeopleQuery}
                placeholder="Cari nama, nomor peserta, email, posisi, department, tipe, atau shift..."
              />

              {/* Baris 2: 4 Filter + Tombol Reset */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                <div className="grid flex-1 grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {/* 1. Filter Role */}
                  <div>
                    <label
                      htmlFor="people-role"
                      className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Role
                    </label>
                    <select
                      id="people-role"
                      value={peopleRole}
                      onChange={(e) => handlePeopleRoleChange(e.target.value)}
                      className={`${inputCls} w-full`}
                    >
                      <option value="">Semua role</option>
                      <option value="hr">HR Administrator</option>
                      <option value="peserta">Peserta</option>
                      {hasUnlinkedPeopleRole && (
                        <option value="__none__">Belum terhubung akun</option>
                      )}
                    </select>
                  </div>

                  {/* 2. Filter Tipe Peserta */}
                  <div>
                    <label
                      htmlFor="people-type"
                      className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Tipe Peserta
                    </label>
                    <select
                      id="people-type"
                      value={peopleRole === 'hr' ? '' : peopleType}
                      onChange={(e) => setPeopleType(e.target.value)}
                      disabled={peopleRole === 'hr'}
                      className={`${inputCls} w-full disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-300`}
                    >
                      <option value="">
                        {peopleRole === 'hr' ? 'Tidak berlaku (HR)' : 'Semua tipe peserta'}
                      </option>
                      {peopleRole !== 'hr' && (
                        <>
                          {peopleEmploymentTypeOptions.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                          <option value="__none__">Belum diatur</option>
                        </>
                      )}
                    </select>
                  </div>

                  {/* 3. Filter Department */}
                  <div>
                    <label
                      htmlFor="people-department"
                      className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Department
                    </label>
                    <select
                      id="people-department"
                      value={peopleDepartment}
                      onChange={(e) => setPeopleDepartment(e.target.value)}
                      className={`${inputCls} w-full`}
                    >
                      <option value="">Semua department</option>
                      <optgroup label="Departemen Standar">
                        {DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Status">
                        <option value="__none__">Belum dipilih</option>
                      </optgroup>
                    </select>
                  </div>

                  {/* 4. Filter Shift (Multiple Combobox) */}
                  <ShiftFilterCombobox
                    id="people-shift"
                    label="Shift"
                    groups={peopleShiftFilterGroups}
                    selectedValues={peopleShifts}
                    onChange={setPeopleShifts}
                    placeholder="Semua shift"
                    loading={shiftLoading}
                    loadError={shiftLoadError}
                    onRetry={() => setShiftRetryTick((t) => t + 1)}
                  />
                </div>

                <button
                  type="button"
                  onClick={resetPeopleFilters}
                  disabled={!hasPeopleFilters}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 lg:mt-5 lg:w-auto"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            <p className="mb-2.5 text-sm text-slate-600" aria-live="polite">
              Showing <span className="font-semibold text-brand-900">{filteredPeople.length}</span> of{' '}
              {employees.length} peserta.
            </p>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Peserta
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Type
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Department
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Shift
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Email
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPeople.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-600">
                        Tidak ada peserta yang cocok dengan pencarian atau filter.
                      </td>
                    </tr>
                  )}
                  {filteredPeople.map((emp) => (
                    <tr key={emp.id} className="transition-colors duration-150 hover:bg-accent-50/40">
                      <td className="whitespace-nowrap px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeId(emp.id)}
                          className="flex items-center gap-3 rounded-lg text-left"
                        >
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-600 text-xs font-bold text-white"
                            aria-hidden="true"
                          >
                            {emp.avatarInitials}
                          </span>
                          <span>
                            <span className="block font-semibold text-accent-700 hover:underline">
                              {emp.name}
                            </span>
                            <span className="block font-mono text-xs text-slate-500">
                              {emp.employeeNo}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={emp.employmentType} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <RoleBadge role={emp.role} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">{emp.department}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {emp.shiftName}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          {emp.shiftIn}&ndash;{emp.shiftOut}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{emp.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {page === 'overtime' && (
          <OvertimeApprovals
            onRefreshRecords={onRefreshRecords}
            onShowToast={onShowToast}
          />
        )}

        {page === 'leaves' && (
          <LeaveApprovals
            requests={leaveRequests}
            onUpdateStatus={onUpdateLeaveStatus}
            onRefresh={onRefreshLeaveRequests}
            onRefreshRecords={onRefreshRecords}
            onShowToast={onShowToast}
          />
        )}

        {page === 'geofence' && (
          <GeofenceZonePage
            zones={geofenceZones}
            onRefresh={onRefreshGeofenceZones}
            onShowToast={onShowToast}
          />
        )}

        {page === 'accounts' && <AccountSettings employees={employees} />}
      </main>

      <EmployeeProfileDrawer
        employee={selectedEmployee}
        records={selectedEmployeeRecords}
        onClose={closeDrawer}
        onEditRecord={openEditRecord}
        onDeleteRecord={openDeleteRecord}
        onAddAdjustment={openCreateAdjustment}
        onShowToast={onShowToast}
        disableEscape={Boolean(editTarget || deleteTarget)}
      />

      <EditAttendanceModal
        target={editTarget}
        onClose={closeEditModal}
        onSaved={handleAdjustmentSaved}
        onShowToast={onShowToast}
      />

      <DeleteAttendanceModal
        target={deleteTarget}
        onClose={closeDeleteModal}
        onDeleted={handleRecordDeleted}
        onShowToast={onShowToast}
      />
    </div>
  );
}