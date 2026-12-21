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
import { DEFAULT_GEOFENCE_ZONES } from './utils/geofenceUtils';
import LoginPage from './components/common/LoginPage';
import {
  attendanceApi,
  authApi,
  employeeApi,
  geofenceApi,
  leaveApi,
  overtimeApi,
  USE_MOCK,
} from './services/api';

const TOAST_STYLES = {
  info: ['border-accent-200 bg-accent-50 text-accent-800', Bell],
  success: ['border-emerald-200 bg-emerald-50 text-emerald-800', CheckCircle2],
  error: ['border-red-200 bg-red-50 text-red-800', XCircle],
};

// Last overtime & leave statuses this browser saw, per user: { [requestId]: 'Pending' | 'Approved' | 'Rejected' }
const readStatusMap = (key) => {
  const raw = localStorage.getItem(key);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const otStatusKey = (u) => `geoattend_ot_status_${u.id}`;
const readOtStatus = (u) => readStatusMap(otStatusKey(u));
const rememberOtStatus = (u, map) => localStorage.setItem(otStatusKey(u), JSON.stringify(map));

const leaveStatusKey = (u) => `geoattend_leave_status_${u.id}`;
const readLeaveStatus = (u) => readStatusMap(leaveStatusKey(u));
const rememberLeaveStatus = (u, map) => localStorage.setItem(leaveStatusKey(u), JSON.stringify(map));

const formatOvertimeRejectToast = (r) => {
  const note = r.admin_note ? String(r.admin_note).trim() : '';
  const shortNote = note.length > 140 ? `${note.slice(0, 140)}…` : note;
  if (shortNote) {
    return `Overtime Anda tanggal ${r.overtime_date} ditolak oleh HR. Catatan: "${shortNote}"`;
  }
  return `Overtime Anda tanggal ${r.overtime_date} ditolak oleh HR.`;
};

export default function App() {
  const [mode, setMode] = useState('employee'); // 'employee' | 'admin'
  const [records, setRecords] = useState(() => (USE_MOCK ? generateInitialAttendanceRecords() : []));
  const [employees, setEmployees] = useState(USE_MOCK ? EMPLOYEES : []);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [overtimeRequests, setOvertimeRequests] = useState([]);
  const [geofenceZones, setGeofenceZones] = useState(() =>
    USE_MOCK ? DEFAULT_GEOFENCE_ZONES : null
  );
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(USE_MOCK ? true : !authApi.hasToken());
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
      setLeaveRequests([]);
      setOvertimeRequests([]);
      setGeofenceZones(null);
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
    if (USE_MOCK) return;
    if (!user) return;
    const load =
      user.role === 'hr'
        ? Promise.all([attendanceApi.fetchAdminReport(), employeeApi.list(), leaveApi.list()]).then(
            ([rep, emps, leaves]) => {
              setRecords(Array.isArray(rep.data) ? rep.data : []);
              setEmployees(Array.isArray(emps.data) ? emps.data : []);
              setLeaveRequests(Array.isArray(leaves.data) ? leaves.data : []);
            }
          )
        : attendanceApi
            .fetchMyHistory()
            .then((res) => setRecords(Array.isArray(res.data) ? res.data : []));
    load.catch((err) => showToast(err.message, 'error'));

    // Muat daftar zona geofence dari database (tidak memblokir data absensi jika gagal sementara)
    const loadZones = user.role === 'hr' ? geofenceApi.list() : geofenceApi.mine();
    loadZones
      .then((res) => setGeofenceZones(Array.isArray(res.data) ? res.data : []))
      .catch((err) => showToast(err.message, 'error'));
  }, [user]);

  // Peserta (non-Magang): muat riwayat lembur & notifikasi saat HR menyetujui/menolak.
  useEffect(() => {
    if (USE_MOCK) return;
    if (user?.role !== 'peserta') return;
    if (user.employee?.employmentType === 'Magang') return;

    const check = async () => {
      try {
        const res = await overtimeApi.mine();
        const data = Array.isArray(res.data) ? res.data : [];
        const seen = readOtStatus(user);
        // Only Pending -> decided transitions this browser saw; old decisions stay silent.
        const decided = data.filter((r) => seen[r.id] === 'Pending' && r.status !== 'Pending');
        decided.forEach((r) => {
          if (r.status === 'Approved') {
            showToast(
              `Overtime Anda tanggal ${r.overtime_date} telah disetujui oleh HR.`,
              'success',
              10000
            );
            return;
          }
          showToast(formatOvertimeRejectToast(r), 'error', 10000);
        });
        rememberOtStatus(user, Object.fromEntries(data.map((r) => [r.id, r.status])));
        setOvertimeRequests(data);
        if (decided.length > 0) {
          attendanceApi
            .fetchMyHistory()
            .then((hist) => setRecords(Array.isArray(hist.data) ? hist.data : []));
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

  // Peserta (semua peserta aktif termasuk Magang): muat riwayat izin & notif saat HR approve/reject.
  useEffect(() => {
    if (USE_MOCK) return;
    if (user?.role !== 'peserta') return;

    const check = async () => {
      try {
        const res = await leaveApi.mine();
        const data = Array.isArray(res.data) ? res.data : [];
        const seen = readLeaveStatus(user);
        const decided = data.filter((r) => seen[r.id] === 'Pending' && r.status !== 'Pending');
        decided.forEach((r) => {
          const rangeLabel =
            r.start_date === r.end_date ? r.start_date : `${r.start_date} s.d. ${r.end_date}`;
          if (r.status === 'Approved') {
            showToast(
              `Pengajuan ${r.leave_type} (${rangeLabel}) telah disetujui oleh HR.`,
              'success',
              10000
            );
            return;
          }
          showToast(
            `Pengajuan ${r.leave_type} (${rangeLabel}) ditolak oleh HR.`,
            'error',
            10000
          );
        });
        rememberLeaveStatus(user, Object.fromEntries(data.map((r) => [r.id, r.status])));
        setLeaveRequests(data);
        if (decided.length > 0) {
          attendanceApi
            .fetchMyHistory()
            .then((hist) => setRecords(Array.isArray(hist.data) ? hist.data : []));
        }
      } catch {
        // ignore; the next tick retries
      }
    };
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [user]);

  const refreshAttendance = async () => {
    if (USE_MOCK) return;
    if (!user) return;
    try {
      const res =
        user.role === 'hr'
          ? await attendanceApi.fetchAdminReport()
          : await attendanceApi.fetchMyHistory();
      setRecords(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const refreshLeaveRequests = async () => {
    if (USE_MOCK) return;
    if (!user) return;
    try {
      const res = user.role === 'hr' ? await leaveApi.list() : await leaveApi.mine();
      setLeaveRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const refreshGeofenceZones = async () => {
    if (USE_MOCK) return;
    if (!user) return;
    try {
      const res = user.role === 'hr' ? await geofenceApi.list() : await geofenceApi.mine();
      setGeofenceZones(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleLogout = async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
    setRecords([]);
    setEmployees([]);
    setLeaveRequests([]);
    setOvertimeRequests([]);
    setGeofenceZones(USE_MOCK ? DEFAULT_GEOFENCE_ZONES : null);
  };

  const todayISO = formatDateISO(new Date());

  const employeeGeofenceZones = useMemo(() => {
    if (!USE_MOCK) return geofenceZones;
    const isDriver =
      String(me?.employmentType ? me.employmentType : '')
        .trim()
        .toLowerCase() === 'driver';
    const targetGroup = isDriver ? 'driver' : 'office';
    return DEFAULT_GEOFENCE_ZONES.filter((z) => z.is_active && z.zone_group === targetGroup);
  }, [geofenceZones, me?.employmentType]);

  const currentEmployeeRecords = useMemo(
    () =>
      records
        .filter((r) => r.employeeId === me?.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [records, me]
  );

  const currentEmployeeLeaves = useMemo(
    () =>
      leaveRequests.filter((r) => {
        if (!me?.id) return true;
        if (r.employee_id === me.id) return true;
        return r.employee?.id === me.id;
      }),
    [leaveRequests, me]
  );

  const currentEmployeeOvertimes = useMemo(
    () =>
      overtimeRequests.filter((r) => {
        if (!me?.id) return true;
        if (r.employee_id === me.id) return true;
        return r.employee?.id === me.id;
      }),
    [overtimeRequests, me]
  );

  const todayRecord = useMemo(() => {
    const found = currentEmployeeRecords.find((r) => r.date === todayISO);
    return found ? found : null;
  }, [currentEmployeeRecords, todayISO]);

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
          const zoneLabel = res.geofence?.zone_name ? ` (${res.geofence.zone_name})` : '';
          showToast(
            `Clock In recorded at ${res.data.actualIn}${zoneLabel} (Validated by Laravel API)`,
            'success'
          );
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
          const zoneLabel = res.geofence?.zone_name ? ` (${res.geofence.zone_name})` : '';
          showToast(
            `Clock Out recorded at ${res.data.actualOut}${zoneLabel} (Validated by Laravel API)`,
            'success'
          );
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
        // Remember it as Pending so the approval/rejection is notified even if it lands before the next poll.
        if (res.data) {
          rememberOtStatus(user, { ...readOtStatus(user), [res.data.id]: 'Pending' });
          setOvertimeRequests((prev) => [
            res.data,
            ...prev.filter((r) => r.id !== res.data.id),
          ]);
        }
        showToast(
          'Permintaan overtime Anda telah dikirim. Menunggu persetujuan HR.',
          'info',
          7000
        );
        return { ok: true, data: res.data };
      } catch (err) {
        showToast(err.message, 'error');
        return { ok: false, error: err.message };
      }
    }

    const newOvertime = {
      id: Date.now(),
      employee_id: me.id,
      overtime_date: payload.overtimeDate,
      start_time: `${payload.startTime}:00`,
      end_time: `${payload.endTime}:00`,
      duration_minutes: payload.overtimeMinutes,
      reason: payload.reason,
      status: 'Pending',
      admin_note: null,
      created_at: new Date().toISOString(),
    };

    setOvertimeRequests((prev) => [newOvertime, ...prev]);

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
        id: Date.now() + 1,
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
    return { ok: true, data: newOvertime };
  };

  const handleSubmitLeave = async (payload) => {
    if (!USE_MOCK) {
      try {
        const formData = new FormData();
        formData.append('leave_type', payload.leaveType);
        formData.append('start_date', payload.startDate);
        formData.append('end_date', payload.endDate);
        formData.append('reason', payload.reason);
        if (payload.attachment) {
          formData.append('attachment', payload.attachment);
        }

        const res = await leaveApi.submit(formData);
        if (res.data) {
          rememberLeaveStatus(user, { ...readLeaveStatus(user), [res.data.id]: 'Pending' });
          setLeaveRequests((prev) => [res.data, ...prev.filter((r) => r.id !== res.data.id)]);
        }
        showToast('Pengajuan izin berhasil dikirim. Menunggu persetujuan HR.', 'info', 7000);
        return { ok: true, data: res.data };
      } catch (err) {
        showToast(err.message, 'error');
        return { ok: false, error: err.message };
      }
    }

    const start = new Date(`${payload.startDate}T00:00:00`);
    const end = new Date(`${payload.endDate}T00:00:00`);
    let totalDays = 0;
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const day = d.getDay();
      if (day !== 0 && day !== 6) totalDays += 1;
    }

    const employmentType = me.employmentType ? me.employmentType : 'Outsourcing';
    const newLeave = {
      id: Date.now(),
      employee_id: me.id,
      employee: {
        id: me.id,
        name: me.name,
        employee_no: me.employeeNo,
        employment_type: employmentType,
      },
      leave_type: payload.leaveType,
      start_date: payload.startDate,
      end_date: payload.endDate,
      total_days: totalDays,
      reason: payload.reason,
      attachment_name: payload.attachment?.name ? payload.attachment.name : null,
      attachment_url: null,
      status: 'Pending',
      admin_note: null,
      created_at: new Date().toISOString(),
    };

    setLeaveRequests((prev) => [newLeave, ...prev]);
    showToast('Pengajuan izin berhasil dikirim. Menunggu persetujuan HR.', 'info', 7000);
    return { ok: true, data: newLeave };
  };

  const handleUpdateLeaveStatus = async (leaveId, { status, adminNote }) => {
    const safeNote = adminNote ? adminNote : null;
    if (!USE_MOCK) {
      try {
        const res = await leaveApi.updateStatus(leaveId, {
          status,
          admin_note: safeNote,
        });
        if (res.data) {
          setLeaveRequests((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
        }
        await refreshAttendance();
        const msg = res.message ? res.message : `Pengajuan izin ditandai sebagai ${status}.`;
        showToast(msg, 'success', 6000);
        return { ok: true, data: res.data };
      } catch (err) {
        showToast(err.message, 'error');
        return { ok: false, error: err.message };
      }
    }

    setLeaveRequests((prev) =>
      prev.map((r) =>
        r.id === leaveId
          ? { ...r, status, admin_note: safeNote, reviewed_at: new Date().toISOString() }
          : r
      )
    );
    showToast(`Pengajuan izin ditandai sebagai ${status}.`, 'success', 5000);
    return { ok: true };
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
          const entry = TOAST_STYLES[t.tone] ? TOAST_STYLES[t.tone] : TOAST_STYLES.info;
          const [style, Icon] = entry;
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
          leaveRequests={currentEmployeeLeaves}
          overtimeRequests={currentEmployeeOvertimes}
          geofenceZones={employeeGeofenceZones}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
          onSubmitOvertime={handleSubmitOvertime}
          onSubmitLeave={handleSubmitLeave}
        />
      ) : (
        <AdminView
          employees={employees}
          records={records}
          leaveRequests={leaveRequests}
          geofenceZones={geofenceZones}
          onUpdateLeaveStatus={handleUpdateLeaveStatus}
          onRefreshLeaveRequests={refreshLeaveRequests}
          onRefreshRecords={refreshAttendance}
          onRefreshGeofenceZones={refreshGeofenceZones}
          onShowToast={showToast}
        />
      )}
    </div>
  );
}