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

const TYPES = ['Outsourcing', 'Magang', 'Driver'];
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

function TypeSelect({ id, value, onChange }) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Tipe peserta
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        <option value="">Semua tipe</option>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
    </>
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
  const [shiftFilter, setShiftFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [shifts, setShifts] = useState({ normal: [], ramadhan: [] });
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
  const [peopleType, setPeopleType] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const search = useDeferredValue(searchQuery.trim().toLowerCase());
  const hasDateFilter = Boolean(startDate || endDate);

  const closeDrawer = useCallback(() => setSelectedEmployeeId(null), []);
  const closeEditModal = useCallback(() => setEditTarget(null), []);
  const closeDeleteModal = useCallback(() => setDeleteTarget(null), []);

  // Muat master shift aktif untuk pengelompokan opsi filter Shift (Normal / Ramadhan)
  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;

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

    const register = (s) => {
      const key = getShiftFilterKey(s);
      if (!key) return;
      if (s.id !== null && s.id !== undefined && s.id !== '') {
        byId.set(String(s.id), key);
      }
      const normName = normalizeShiftName(s.name);
      if (normName && !byName.has(normName)) {
        byName.set(normName, key);
      }
    };

    shifts.normal.forEach(register);
    shifts.ramadhan.forEach(register);

    return { byId, byName };
  }, [shifts.normal, shifts.ramadhan]);

  const resolveRecordShiftKey = useCallback(
    (rec) => {
      if (rec.shiftId !== null && rec.shiftId !== undefined && rec.shiftId !== '') {
        const hit = shiftLookup.byId.get(String(rec.shiftId));
        if (hit) return hit;
        return `id:${rec.shiftId}`;
      }

      const normName = normalizeShiftName(rec.shiftName);
      if (!normName) return '';

      const hitByName = shiftLookup.byName.get(normName);
      if (hitByName) return hitByName;

      return `name:${normName}`;
    },
    [shiftLookup]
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
    const labelMap = new Map([['__none__', 'Belum ada shift']]);

    const normal = shifts.normal.map((s) => {
      const value = getShiftFilterKey(s);
      const label = formatShiftFilterLabel(s);
      labelMap.set(value, label);
      return { value, label };
    });

    const ramadhan = shifts.ramadhan.map((s) => {
      const value = getShiftFilterKey(s);
      const label = formatShiftFilterLabel(s);
      labelMap.set(value, label);
      return { value, label };
    });

    return {
      shiftFilterGroups: { normal, ramadhan },
      shiftLabelMap: labelMap,
    };
  }, [shifts.normal, shifts.ramadhan]);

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
            !shiftFilter ||
            (shiftFilter === '__none__' ? !shiftKey : shiftKey === shiftFilter);

          return matchSearch && matchRole && matchType && matchDepartment && matchShift;
        })
        .map((item) => item.rec),
    [enrichedRecords, search, roleFilter, selectedType, departmentFilter, shiftFilter]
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

  const filteredPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (!q || e.name.toLowerCase().includes(q) || e.employeeNo.toLowerCase().includes(q)) &&
        (!peopleType || e.employmentType === peopleType)
    );
  }, [employees, peopleQuery, peopleType]);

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
      shiftFilter ||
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
      if (shiftFilter) {
        filterParts.push(`Shift: ${shiftLabelMap.get(shiftFilter) || shiftFilter}`);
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
    setShiftFilter('');
    setStartDate('');
    setEndDate('');
    setReportError('');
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

              {/* Baris 2: 4 Filter (Role, Tipe Peserta, Department, Shift) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="report-role"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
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
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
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
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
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

                <div>
                  <label
                    htmlFor="report-shift"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Shift
                  </label>
                  <select
                    id="report-shift"
                    value={shiftFilter}
                    onChange={(e) => setShiftFilter(e.target.value)}
                    className={`${inputCls} w-full`}
                  >
                    <option value="">Semua shift</option>
                    {shiftFilterGroups.normal.length > 0 && (
                      <optgroup label="Shift Normal">
                        {shiftFilterGroups.normal.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {shiftFilterGroups.ramadhan.length > 0 && (
                      <optgroup label="Shift Ramadhan">
                        {shiftFilterGroups.ramadhan.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Status">
                      <option value="__none__">Belum ada shift</option>
                    </optgroup>
                  </select>
                </div>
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
            <div
              role="search"
              className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <SearchField
                id="people-search"
                label="Cari nama atau nomor peserta"
                value={peopleQuery}
                onChange={setPeopleQuery}
                placeholder="Cari nama atau nomor peserta..."
              />
              <TypeSelect id="people-type" value={peopleType} onChange={setPeopleType} />
            </div>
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
                      Position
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
                        Tidak ada peserta yang cocok dengan pencarian.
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
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">{emp.position}</td>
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