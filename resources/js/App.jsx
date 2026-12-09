import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, X, XCircle } from 'lucide-react';
import TopModeBar from './components/common/TopModeBar';
import EmployeeView from './components/employee/EmployeeView';
import AdminView from './components/admin/AdminView';
import {
  CURRENT_EMPLOYEE,
  EMPLOYEES,
  generateInitialAttendanceRecords,
} from './data/mockData';
import {
  calculateAttendanceMetrics,
  formatDateISO,
  formatTimeHHMM,
} from './utils/timeUtils';
import LoginPage from './components/common/LoginPage';
import { attendanceApi, authApi, employeeApi, overtimeApi, USE_MOCK } from './services/api';

const TOAST_STYLES = {
  info: ['border-accent-200 bg-accent-50 text-accent-800', Bell],
  success: ['border-emerald-200 bg-emerald-50 text-emerald-800', CheckCircle2],
  error: ['border-red-200 bg-red-50 text-red-800', XCircle],
};

// Last overtime statuses this browser saw, per user: { [requestId]: 'Pending' | 'Approved' | 'Rejected' }
const otStatusKey = (u) => `geoattend_ot_status_${u.id}`;
const readOtStatus = (u) => JSON.parse(localStorage.getItem(otStatusKey(u)) || '{}');
const rememberOtStatus = (u, map) => localStorage.setItem(otStatusKey(u), JSON.stringify(map));

export default function App() {
  const [mode, setMode] = useState('employee'); // 'employee' | 'admin'
  const [records, setRecords] = useState(() => (USE_MOCK ? generateInitialAttendanceRecords() : []));
  const [employees, setEmployees] = useState(USE_MOCK ? EMPLOYEES : []);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(USE_MOCK || !authApi.hasToken());
  // Mock mode: fixed demo employee. API mode: the logged-in peserta (null for HR).
  const me = USE_MOCK ? CURRENT_EMPLOYEE : user?.employee;
  const [toasts, setToasts] = useState([]);

  const dismissToast = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));
  const showToast = (message, tone = 'info', ms = 5000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => dismissToast(id), ms);
  };

  // Restore session on load, and drop it when any request returns 401
  useEffect(() => {
    if (USE_MOCK) return;
    const onLogout = () => {
      setUser(null);
      setRecords([]);
      setEmployees([]);
    };
    window.addEventListener('auth:logout', onLogout);
    if (authApi.hasToken()) {
      authApi
        .me()
        .then((res) => setUser(res.user))
        .catch(() => {})
        .finally(() => setAuthReady(true));
    }
    return () => window.removeEventListener('auth:logout', onLogout);
  }, []);

  // Load role-specific data from the API once logged in
  useEffect(() => {
    if (USE_MOCK || !user) return;
    const load =
      user.role === 'hr'
        ? Promise.all([attendanceApi.fetchAdminReport(), employeeApi.list()]).then(
            ([rep, emps]) => {
              setRecords(rep.data || []);
              setEmployees(emps.data || []);
            }
          )
        : attendanceApi.fetchMyHistory().then((res) => setRecords(res.data || []));
    load.catch((err) => showToast(err.message, 'error'));
  }, [user]);

  // Peserta: notify when HR approves/rejects an overtime request.
  useEffect(() => {
    if (USE_MOCK || user?.role !== 'peserta' || user.employee?.employmentType === 'Magang') return;
    const check = async () => {
      try {
        const { data = [] } = await overtimeApi.mine();
        const seen = readOtStatus(user);
        // Only Pending -> decided transitions this browser saw; old decisions stay silent.
        const decided = data.filter((r) => seen[r.id] === 'Pending' && r.status !== 'Pending');
        decided.forEach((r) =>
          r.status === 'Approved'
            ? showToast(`Overtime Anda tanggal ${r.overtime_date} telah disetujui oleh HR.`, 'success', 10000)
            : showToast(`Overtime Anda tanggal ${r.overtime_date} ditolak oleh HR.`, 'error', 10000)
        );
        rememberOtStatus(user, Object.fromEntries(data.map((r) => [r.id, r.status])));
        if (decided.length) {
          attendanceApi.fetchMyHistory().then((res) => setRecords(res.data || []));
        }
      } catch {
        // ignore; the next tick retries
      }
    };
    check();
    // ponytail: 60s polling; switch to Laravel broadcasting if notifications must be instant
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [user]);

  const handleLogout = async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
    setRecords([]);
  };

  const todayISO = formatDateISO(new Date());

  const currentEmployeeRecords = useMemo(
    () =>
      records
        .filter((r) => r.employeeId === me?.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [records, me]
  );

  const todayRecord = useMemo(
    () => currentEmployeeRecords.find((r) => r.date === todayISO) || null,
    [currentEmployeeRecords, todayISO]
  );

  const handleClockIn = async ({ latitude, longitude }) => {
    const nowTime = formatTimeHHMM(new Date());

    if (!USE_MOCK) {
      try {
        const res = await attendanceApi.clockIn({
          latitude,
          longitude,
        });
        if (res.data) {
          setRecords((prev) => [res.data, ...prev.filter((r) => r.id !== res.data.id)]);
          showToast(`Clock In recorded at ${res.data.actualIn} (Validated by Laravel API)`, 'success');
          return;
        }
      } catch (err) {
        showToast(err.message, 'error');
        return;
      }
    }

    const metrics = calculateAttendanceMetrics({
      shiftIn: me.shiftIn,
      shiftOut: me.shiftOut,
      actualIn: nowTime,
      actualOut: null,
      shiftScheduleMinute: me.shiftScheduleMinute,
      overtimeMinutes: 0,
    });

    const newRecord = {
      id: Date.now(),
      employeeId: me.id,
      employeeNo: me.employeeNo,
      employeeName: me.name,
      position: me.position,
      department: me.department,
      date: todayISO,
      shiftName: me.shiftName,
      shiftIn: me.shiftIn,
      shiftOut: me.shiftOut,
      actualIn: nowTime,
      actualOut: '',
      minuteIn: metrics.minuteIn,
      minuteOut: 0,
      actualWorkingMinute: 0,
      shiftScheduleMinute: me.shiftScheduleMinute,
      remark: metrics.remark,
      overtimeReason: '-',
      overtimeStart: '-',
      overtimeEnd: '-',
      overtimeMinutes: 0,
      overtimeHours: 0,
    };

    setRecords((prev) => [newRecord, ...prev]);
    showToast(`Clock In successful at ${nowTime}. Have a productive day!`, 'success');
  };

  const handleClockOut = async ({ latitude, longitude }) => {
    if (!todayRecord) return;
    const nowTime = formatTimeHHMM(new Date());

    if (!USE_MOCK) {
      try {
        const res = await attendanceApi.clockOut({
          latitude,
          longitude,
        });
        if (res.data) {
          setRecords((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
          showToast(`Clock Out recorded at ${res.data.actualOut} (Validated by Laravel API)`, 'success');
          return;
        }
      } catch (err) {
        showToast(err.message, 'error');
        return;
      }
    }

    const metrics = calculateAttendanceMetrics({
      shiftIn: todayRecord.shiftIn,
      shiftOut: todayRecord.shiftOut,
      actualIn: todayRecord.actualIn,
      actualOut: nowTime,
      shiftScheduleMinute: todayRecord.shiftScheduleMinute,
      overtimeMinutes: todayRecord.overtimeMinutes,
    });

    setRecords((prev) =>
      prev.map((rec) =>
        rec.id === todayRecord.id
          ? {
              ...rec,
              actualOut: nowTime,
              minuteIn: metrics.minuteIn,
              minuteOut: metrics.minuteOut,
              actualWorkingMinute: metrics.actualWorkingMinute,
              remark: metrics.remark,
            }
          : rec
      )
    );
    showToast(`Clock Out successful at ${nowTime}.`, 'success');
  };

  const handleSubmitOvertime = async (payload) => {
    if (!USE_MOCK) {
      try {
        const res = await attendanceApi.submitOvertimeRequest({
          ...payload,
        });
        // Pending until HR approves, so the attendance record stays unchanged for now.
        // Remember it as Pending so the approval is notified even if it lands before the next poll.
        rememberOtStatus(user, { ...readOtStatus(user), [res.data.id]: 'Pending' });
        showToast('Permintaan overtime Anda telah dikirim. Menunggu persetujuan HR.', 'info', 7000);
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    setRecords((prev) => {
      const existing = prev.find(
        (r) => r.employeeId === me.id && r.date === payload.overtimeDate
      );

      if (existing) {
        return prev.map((r) =>
          r.id === existing.id
            ? {
                ...r,
                overtimeReason: payload.reason,
                overtimeStart: payload.startTime,
                overtimeEnd: payload.endTime,
                overtimeMinutes: payload.overtimeMinutes,
                overtimeHours: payload.overtimeHours,
                remark: r.minuteIn > 0 ? 'Late & Overtime' : 'Overtime',
              }
            : r
        );
      }

      const newOtRecord = {
        id: Date.now(),
        employeeId: me.id,
        employeeNo: me.employeeNo,
        employeeName: me.name,
        position: me.position,
        department: me.department,
        date: payload.overtimeDate,
        shiftName: me.shiftName,
        shiftIn: me.shiftIn,
        shiftOut: me.shiftOut,
        actualIn: me.shiftIn,
        actualOut: payload.endTime,
        minuteIn: 0,
        minuteOut: payload.overtimeMinutes,
        actualWorkingMinute: me.shiftScheduleMinute + payload.overtimeMinutes,
        shiftScheduleMinute: me.shiftScheduleMinute,
        remark: 'Overtime',
        overtimeReason: payload.reason,
        overtimeStart: payload.startTime,
        overtimeEnd: payload.endTime,
        overtimeMinutes: payload.overtimeMinutes,
        overtimeHours: payload.overtimeHours,
      };
      return [newOtRecord, ...prev];
    });

    showToast('Permintaan overtime Anda telah dikirim. Menunggu persetujuan HR.', 'info', 7000);
  };

  if (!USE_MOCK && !authReady) return null;
  if (!USE_MOCK && !user) return <LoginPage onLoggedIn={setUser} />;

  const viewMode = USE_MOCK ? mode : user.role === 'hr' ? 'admin' : 'employee';

  return (
    <div className="min-h-screen bg-surface">
      <TopModeBar mode={viewMode} setMode={setMode} user={user} onLogout={handleLogout} />

      {/* Notifications (top of screen, both views) */}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => {
          const [style, Icon] = TOAST_STYLES[t.tone] || TOAST_STYLES.info;
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${style}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex-1">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Close notification"
                className="rounded p-0.5 opacity-60 transition hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      {viewMode === 'employee' ? (
        <EmployeeView
          employee={me}
          employeeRecords={currentEmployeeRecords}
          todayRecord={todayRecord}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
          onSubmitOvertime={handleSubmitOvertime}
        />
      ) : (
        <AdminView employees={employees} records={records} />
      )}
    </div>
  );
}
