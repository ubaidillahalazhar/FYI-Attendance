import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  LogIn,
  LogOut,
  ClipboardList,
  Clock4,
  CalendarOff,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  Briefcase,
  Lock,
  Loader2,
  CheckCircle2,
  ChevronRight,
  Paperclip,
} from 'lucide-react';
import AttendanceHistoryModal from './AttendanceHistoryModal';
import OvertimeRequestModal from './OvertimeRequestModal';
import LeaveRequestModal from './LeaveRequestModal';
import StatusBadge from '../common/StatusBadge';
import { OFFICE_COORDS } from '../../utils/geofenceUtils';
import { formatDateISO, timeToMinutes } from '../../utils/timeUtils';
import { leaveApi, USE_MOCK } from '../../services/api';

const pad = (n) => String(n).padStart(2, '0');
const greeting = (h) => (h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam');
const fmtDuration = (min) => (min > 0 ? `${Math.floor(min / 60)}j ${pad(min % 60)}m` : '—');
const hhmm = (t) => (t ? String(t).slice(0, 5) : '-');
const formatOtHours = (minutes) => `${(Number(minutes ? minutes : 0) / 60).toFixed(2)} jam`;
const formatDistance = (meters) => {
  if (meters === null) return '—';
  if (meters === undefined) return '—';
  if (meters >= 1000) return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
  return `${meters} m`;
};
const shortDate = (iso) => {
  const clean = String(iso ? iso : '').slice(0, 10);
  if (!clean) return '-';
  return new Date(`${clean}T00:00`).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
};

// Fallback sementara sebelum API mengirim daftar zona aktif dari tabel geofence_zones.
// Validasi akhir tetap dijalankan di server (AttendanceController.php).
const DEFAULT_DRIVER_ZONES = [
  {
    code: 'driver-orange-county',
    name: 'Orange County Lippo Cikarang',
    zone_group: 'driver',
    latitude: -6.3303161,
    longitude: 107.1645954,
    radius_meters: 150,
    is_active: true,
  },
  {
    code: 'driver-crown-court',
    name: 'Apartemen Crown Court Executive Condominium',
    zone_group: 'driver',
    latitude: -6.3296626,
    longitude: 107.1347426,
    radius_meters: 150,
    is_active: true,
  },
];

const normalizeZone = (z, index) => {
  if (!z) return null;
  const isActive =
    z.is_active !== undefined
      ? Boolean(z.is_active)
      : z.isActive !== undefined
        ? Boolean(z.isActive)
        : true;
  if (!isActive) return null;

  const rawLat = z.latitude !== undefined ? z.latitude : z.lat;
  const rawLng = z.longitude !== undefined ? z.longitude : z.lng;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat)) return null;
  if (!Number.isFinite(lng)) return null;

  const rawRadius = z.radius_meters !== undefined ? z.radius_meters : z.radiusMeters;
  const parsedRadius = Math.round(Number(rawRadius));
  const radius = Number.isFinite(parsedRadius) && parsedRadius > 0 ? parsedRadius : 100;

  return {
    id: z.id !== undefined ? z.id : null,
    code: z.code ? String(z.code) : `zone-${index}`,
    name: z.name ? String(z.name) : 'Lokasi Absensi',
    zone_group: z.zone_group ? String(z.zone_group) : z.zoneGroup ? String(z.zoneGroup) : 'office',
    latitude: lat,
    longitude: lng,
    radius_meters: radius,
  };
};

const haversineDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const earthRadius = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const latDelta = toRad(lat2 - lat1);
  const lngDelta = toRad(lng2 - lng1);

  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(lngDelta / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));

  return Math.round(earthRadius * c);
};

const evaluateGeofenceZones = (lat, lng, zones) => {
  let nearestValid = null;
  let nearestOverall = null;

  const checked = zones.map((zone) => {
    const distanceMeters = haversineDistanceMeters(lat, lng, zone.latitude, zone.longitude);
    const isWithinRadius = distanceMeters <= zone.radius_meters;
    const entry = {
      ...zone,
      distance_meters: distanceMeters,
      is_within_radius: isWithinRadius,
    };

    if (nearestOverall === null) {
      nearestOverall = entry;
    } else if (distanceMeters < nearestOverall.distance_meters) {
      nearestOverall = entry;
    }

    if (isWithinRadius) {
      if (nearestValid === null) {
        nearestValid = entry;
      } else if (distanceMeters < nearestValid.distance_meters) {
        nearestValid = entry;
      }
    }

    return entry;
  });

  const selected = nearestValid !== null ? nearestValid : nearestOverall;

  return {
    isInside: nearestValid !== null,
    selected,
    zones: checked,
  };
};

const getBrowserCoordinates = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser ini tidak mendukung deteksi lokasi (GPS).'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (err) => {
        if (err && err.code === 1) {
          reject(new Error('Izin lokasi ditolak. Aktifkan akses lokasi browser lalu tekan Perbarui.'));
          return;
        }
        if (err && err.code === 2) {
          reject(new Error('Sinyal lokasi tidak tersedia. Pastikan GPS aktif lalu coba lagi.'));
          return;
        }
        if (err && err.code === 3) {
          reject(new Error('Waktu pencarian lokasi habis. Silakan tekan Perbarui.'));
          return;
        }
        reject(new Error('Gagal membaca lokasi perangkat.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });

const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);
const isLeaveRecord = (r) => Boolean(r) && LEAVE_STATUSES.has(r.remark);
const isAbsentRecord = (r) => r?.remark === 'Absent';
const isNoClockInRecord = (r) =>
  Boolean(r) &&
  !isLeaveRecord(r) &&
  !isAbsentRecord(r) &&
  Boolean(r.isNoClockIn ? true : r.remark === 'No Clock In');
const isNoClockOutRecord = (r) =>
  Boolean(r) &&
  !isLeaveRecord(r) &&
  !isAbsentRecord(r) &&
  Boolean(r.isNoClockOut ? true : r.remark === 'No Clock Out');
const isEarlyOutRecord = (r) =>
  Boolean(r) &&
  !isLeaveRecord(r) &&
  !isAbsentRecord(r) &&
  !isNoClockOutRecord(r) &&
  Boolean(r.isEarlyOut ? true : r.remark === 'Early Out');

export default function EmployeeView({
  employee,
  employeeRecords,
  todayRecord,
  leaveRequests = [],
  overtimeRequests = [],
  geofenceZones = null,
  onClockIn,
  onClockOut,
  onSubmitOvertime,
  onSubmitLeave,
}) {
  const [now, setNow] = useState(new Date());
  // API mode: locked until a real GPS fix says we're inside. Mock mode: simulator decides.
  const [isInsideGeofence, setIsInsideGeofence] = useState(USE_MOCK);
  const [distanceMeters, setDistanceMeters] = useState(USE_MOCK ? 32 : null);
  const [nearestZone, setNearestZone] = useState(null);
  const [zoneStatuses, setZoneStatuses] = useState([]);
  const [mockZoneCode, setMockZoneCode] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [busy, setBusy] = useState(false);
  const [openingFileId, setOpeningFileId] = useState(null);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showOvertimeModal, setShowOvertimeModal] = useState(false);
  const [resubmitOvertime, setResubmitOvertime] = useState(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  const isDriver =
    String(employee?.employmentType ? employee.employmentType : '')
      .trim()
      .toLowerCase() === 'driver';

  const allowedZones = useMemo(() => {
    let rawZones;
    if (Array.isArray(geofenceZones)) {
      rawZones = geofenceZones;
    } else if (Array.isArray(employee?.allowedGeofenceZones)) {
      rawZones = employee.allowedGeofenceZones;
    } else if (Array.isArray(employee?.allowed_geofence_zones)) {
      rawZones = employee.allowed_geofence_zones;
    } else if (isDriver) {
      rawZones = DEFAULT_DRIVER_ZONES;
    } else {
      rawZones = [
        {
          code: 'office-main',
          name: 'Kantor Utama',
          zone_group: 'office',
          latitude: OFFICE_COORDS.lat,
          longitude: OFFICE_COORDS.lng,
          radius_meters: OFFICE_COORDS.radiusMeters,
          is_active: true,
        },
      ];
    }

    return rawZones.map(normalizeZone).filter(Boolean);
  }, [geofenceZones, employee?.allowedGeofenceZones, employee?.allowed_geofence_zones, isDriver]);

  const hasZones = allowedZones.length > 0;
  const showZoneList = isDriver ? hasZones : allowedZones.length > 1;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Returns the fix (or null on error) so clock actions can send the real coordinates.
  const handleTestRealGps = useCallback(async () => {
    if (!hasZones) {
      setIsInsideGeofence(false);
      setDistanceMeters(null);
      setNearestZone(null);
      setZoneStatuses([]);
      setGpsError('');
      return null;
    }

    setGpsLoading(true);
    setGpsError('');
    try {
      const coords = await getBrowserCoordinates();
      const evaluated = evaluateGeofenceZones(coords.lat, coords.lng, allowedZones);
      setDistanceMeters(evaluated.selected ? evaluated.selected.distance_meters : null);
      setNearestZone(evaluated.selected);
      setZoneStatuses(evaluated.zones);
      setIsInsideGeofence(evaluated.isInside);
      return {
        lat: coords.lat,
        lng: coords.lng,
        isInside: evaluated.isInside,
        zone: evaluated.selected,
        zones: evaluated.zones,
      };
    } catch (err) {
      setIsInsideGeofence(false);
      setDistanceMeters(null);
      setNearestZone(null);
      setZoneStatuses([]);
      setGpsError(err?.message ? err.message : 'Gagal membaca lokasi perangkat.');
      return null;
    } finally {
      setGpsLoading(false);
    }
  }, [allowedZones, hasZones]);

  const applyMockInside = useCallback(
    (zone) => {
      if (!zone) return;
      setMockZoneCode(zone.code);
      setIsInsideGeofence(true);
      setDistanceMeters(32);
      setNearestZone({ ...zone, distance_meters: 32, is_within_radius: true });
      setZoneStatuses(
        allowedZones.map((z) => {
          const dist =
            z.code === zone.code
              ? 32
              : haversineDistanceMeters(zone.latitude, zone.longitude, z.latitude, z.longitude);
          return {
            ...z,
            distance_meters: dist,
            is_within_radius: dist <= z.radius_meters,
          };
        })
      );
      setGpsError('');
    },
    [allowedZones]
  );

  const applyMockOutside = useCallback(() => {
    const baseZone = allowedZones[0] ? allowedZones[0] : null;
    setMockZoneCode(null);
    setIsInsideGeofence(false);
    setDistanceMeters(840);
    setNearestZone(baseZone ? { ...baseZone, distance_meters: 840, is_within_radius: false } : null);
    setZoneStatuses(
      allowedZones.map((z, idx) => {
        const dist = idx === 0 ? 840 : 1840;
        return {
          ...z,
          distance_meters: dist,
          is_within_radius: false,
        };
      })
    );
    setGpsError('');
  }, [allowedZones]);

  useEffect(() => {
    if (!USE_MOCK) {
      if (hasZones) {
        handleTestRealGps();
      } else {
        setIsInsideGeofence(false);
        setDistanceMeters(null);
        setNearestZone(null);
        setZoneStatuses([]);
        setGpsError('');
      }
      return;
    }

    if (!hasZones) {
      setMockZoneCode(null);
      setIsInsideGeofence(false);
      setDistanceMeters(null);
      setNearestZone(null);
      setZoneStatuses([]);
      return;
    }

    applyMockInside(allowedZones[0]);
  }, [allowedZones, hasZones, handleTestRealGps, applyMockInside]);

  // Mock mode sends selected allowed zone coords (simulator). API mode takes a fresh GPS fix
  // at click time; the server re-validates against database geofence_zones.
  const clockWithLocation = async (action) => {
    if (!hasZones) return;
    setBusy(true);
    try {
      if (USE_MOCK) {
        const selectedMock = allowedZones.find((z) => z.code === mockZoneCode);
        const target = selectedMock ? selectedMock : allowedZones[0];
        return await action({ latitude: target.latitude, longitude: target.longitude });
      }
      const fix = await handleTestRealGps();
      if (fix) await action({ latitude: fix.lat, longitude: fix.lng });
    } finally {
      setBusy(false);
    }
  };

  const openMyAttachment = async (leave) => {
    if (USE_MOCK) return;
    if (!leave.attachment_path) return;
    setOpeningFileId(leave.id);
    try {
      const { blob } = await leaveApi.fetchAttachmentBlob(leave.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      // biarkan silent atau gunakan toast di parent bila diperlukan
    } finally {
      setOpeningFileId(null);
    }
  };

  const openNewOvertimeModal = () => {
    setResubmitOvertime(null);
    setShowOvertimeModal(true);
  };

  const openResubmitOvertimeModal = (req) => {
    setResubmitOvertime(req);
    setShowOvertimeModal(true);
  };

  const closeOvertimeModal = () => {
    setShowOvertimeModal(false);
    setResubmitOvertime(null);
  };

  const activeOvertimeDates = useMemo(() => {
    const dates = new Set();
    overtimeRequests.forEach((r) => {
      if (r.status === 'Rejected') return;
      const dateKey = String(r.overtime_date ? r.overtime_date : '').slice(0, 10);
      if (dateKey) dates.add(dateKey);
    });
    return dates;
  }, [overtimeRequests]);

  const latestRejectedIdByDate = useMemo(() => {
    const map = new Map();
    overtimeRequests.forEach((r) => {
      if (r.status !== 'Rejected') return;
      const dateKey = String(r.overtime_date ? r.overtime_date : '').slice(0, 10);
      if (!dateKey) return;
      const current = map.get(dateKey);
      if (current === undefined ? true : r.id > current) {
        map.set(dateKey, r.id);
      }
    });
    return map;
  }, [overtimeRequests]);

  const todayLeave = isLeaveRecord(todayRecord);
  const todayAbsent = isAbsentRecord(todayRecord);
  const todayNoClockIn = isNoClockInRecord(todayRecord);
  const todayNoClockOut = isNoClockOutRecord(todayRecord);

  const hasClockedIn = Boolean(todayRecord?.actualIn);
  const hasClockedOut = Boolean(todayRecord?.actualOut);
  const done = hasClockedIn && hasClockedOut;
  const locked = !hasZones ? true : !isInsideGeofence ? true : gpsLoading;

  // Live worked time while on shift; stop ticking if finalized as No Clock Out or on approved leave.
  const inMin = hasClockedIn ? timeToMinutes(todayRecord.actualIn) : null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const workedMin = done
    ? todayRecord.actualWorkingMinute
    : hasClockedIn && !todayNoClockOut && !todayLeave && inMin !== null
      ? Math.max(0, (nowMin < inMin ? nowMin + 1440 : nowMin) - inMin)
      : 0;

  const firstName = employee.name.split(' ')[0];
  const recent = employeeRecords.slice(0, 3);
  const recentLeaves = leaveRequests.slice(0, 5);
  const recentOvertimes = overtimeRequests.slice(0, 5);
  const canOvertime = employee.employmentType !== 'Magang';

  const displayedZones = zoneStatuses.length > 0 ? zoneStatuses : allowedZones;
  const fallbackZone = nearestZone ? nearestZone : allowedZones[0] ? allowedZones[0] : null;
  const activeRadiusText = fallbackZone ? fallbackZone.radius_meters : OFFICE_COORDS.radiusMeters;
  const activeZoneLabel = isDriver
    ? fallbackZone
      ? fallbackZone.name
      : 'basecamp'
    : 'kantor';

  // Location card state
  const loc = !hasZones
    ? { tone: 'border-amber-200 bg-amber-50', icon: AlertTriangle, iconCls: 'text-amber-600', title: 'Zona absensi belum tersedia', titleCls: 'text-amber-800' }
    : gpsLoading
      ? { tone: 'border-slate-200 bg-slate-50', icon: Loader2, iconCls: 'animate-spin text-slate-500', title: 'Mencari lokasi Anda…', titleCls: 'text-slate-700' }
      : gpsError
        ? { tone: 'border-amber-200 bg-amber-50', icon: AlertTriangle, iconCls: 'text-amber-600', title: 'Lokasi tidak terbaca', titleCls: 'text-amber-800' }
        : isInsideGeofence
          ? {
              tone: 'border-emerald-200 bg-emerald-50',
              icon: MapPin,
              iconCls: 'text-emerald-600',
              title: isDriver ? 'Di dalam area basecamp' : 'Di dalam area kantor',
              titleCls: 'text-emerald-800',
            }
          : {
              tone: 'border-red-200 bg-red-50',
              icon: AlertTriangle,
              iconCls: 'text-red-600',
              title: isDriver ? 'Di luar radius basecamp' : 'Di luar radius kantor',
              titleCls: 'text-red-700',
            };
  const LocIcon = loc.icon;

  const locSubtitle = !hasZones
    ? `Belum ada lokasi aktif untuk tipe ${employee.employmentType}. Hubungi HR.`
    : gpsError
      ? gpsError
      : `${formatDistance(distanceMeters)} dari ${activeZoneLabel} · maks ${activeRadiusText} m`;

  const action = !hasClockedIn
    ? { label: 'Clock In Sekarang', icon: LogIn, onClick: () => clockWithLocation(onClockIn), cls: 'bg-accent-600 hover:bg-accent-700 shadow-accent-600/25' }
    : { label: 'Clock Out', icon: LogOut, onClick: () => clockWithLocation(onClockOut), cls: 'bg-brand-900 hover:bg-brand-800 shadow-brand-900/25' };
  const ActionIcon = action.icon;

  const todayMissingIn = todayAbsent ? true : todayNoClockIn;
  const todayMissingOut = todayAbsent ? true : todayNoClockOut;
  const todayInText = todayRecord?.actualIn
    ? todayRecord.actualIn
    : todayMissingIn
      ? 'No Clock In'
      : todayLeave
        ? '-'
        : '--:--';
  const todayOutText = todayRecord?.actualOut
    ? todayRecord.actualOut
    : todayMissingOut
      ? 'No Clock Out'
      : todayLeave
        ? '-'
        : '--:--';

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-10 pt-5 sm:max-w-lg">
      {/* Greeting + live clock */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-accent-700 p-5 text-white shadow-lg shadow-brand-900/20">
        <div className="flex items-start gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-base font-bold ring-2 ring-white/25"
            aria-hidden="true"
          >
            {employee.avatarInitials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-accent-100">{greeting(now.getHours())},</p>
            <h2 className="truncate text-lg font-bold leading-tight">{firstName}</h2>
            <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-accent-100">
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {employee.position}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge status={employee.employmentType} />
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-accent-100">
            {employee.employeeNo}
          </span>
        </div>

        <div className="mt-5 border-t border-white/10 pt-4 text-center">
          <p className="text-sm text-accent-100">
            {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <p className="mt-1 font-mono text-5xl font-bold tabular-nums tracking-tight" aria-live="off">
            {pad(now.getHours())}:{pad(now.getMinutes())}
            <span className="text-3xl text-accent-200">:{pad(now.getSeconds())}</span>
          </p>
          <p className="mt-1.5 text-xs text-accent-100">
            {employee.shiftName} · {employee.shiftIn}–{employee.shiftOut}
          </p>
        </div>
      </section>

      {/* Location */}
      <section
        aria-live="polite"
        className={`mt-4 rounded-2xl border p-3.5 transition-colors duration-200 ${loc.tone}`}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70">
            <LocIcon className={`h-5 w-5 ${loc.iconCls}`} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${loc.titleCls}`}>{loc.title}</p>
            <p className="text-xs text-slate-600">{locSubtitle}</p>
          </div>
          {!USE_MOCK && (
            <button
              type="button"
              onClick={handleTestRealGps}
              disabled={gpsLoading ? true : !hasZones}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold text-accent-700 shadow-sm ring-1 ring-slate-200 transition-colors duration-200 hover:bg-accent-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${gpsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Perbarui
            </button>
          )}
        </div>

        {showZoneList && (
          <div className="mt-3 border-t border-black/10 pt-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              {isDriver ? 'Basecamp Absensi Driver' : 'Lokasi Absensi Diizinkan'}
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {displayedZones.map((zone) => {
                const hasDist = zone.distance_meters !== undefined && zone.distance_meters !== null;
                const insideZone = Boolean(zone.is_within_radius);
                return (
                  <li
                    key={zone.code}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/70 px-2.5 py-1.5 ring-1 ring-black/5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-800">{zone.name}</p>
                      <p className="text-[11px] text-slate-500">Radius maks {zone.radius_meters} m</p>
                    </div>
                    {hasDist && (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          insideZone
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {formatDistance(zone.distance_meters)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Today */}
      <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-brand-900">Absensi Hari Ini</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {todayLeave ? (
              <StatusBadge status={todayRecord.remark} />
            ) : todayAbsent ? (
              <StatusBadge status="Absent" />
            ) : (
              <>
                {hasClockedIn &&
                  (todayRecord.minuteIn > 0 ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                      Terlambat {todayRecord.minuteIn} mnt
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      Tepat waktu
                    </span>
                  ))}
                {todayNoClockIn && <StatusBadge status="No Clock In" />}
                {todayNoClockOut && <StatusBadge status="No Clock Out" />}
              </>
            )}
          </div>
        </div>

        {/* Progress: Masuk -> Pulang -> Durasi */}
        <ol className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            { label: 'Masuk', value: todayInText, on: hasClockedIn, missing: todayMissingIn },
            { label: 'Pulang', value: todayOutText, on: hasClockedOut, missing: todayMissingOut },
            {
              label: done ? 'Total kerja' : 'Durasi',
              value: todayLeave ? '-' : hasClockedIn && !todayNoClockOut ? fmtDuration(workedMin) : '',
              on: done,
              missing: false,
            },
          ].map((s) => (
            <li
              key={s.label}
              className={`rounded-2xl px-2 py-3 ring-1 ${
                s.on
                  ? 'bg-accent-50 ring-accent-200'
                  : s.missing
                    ? 'bg-red-50/70 ring-red-200'
                    : 'bg-slate-50 ring-slate-200'
              }`}
            >
              <p className="text-xs font-medium text-slate-600">{s.label}</p>
              <p
                className={`mt-1 font-mono font-bold tabular-nums ${
                  s.missing
                    ? 'text-xs leading-6 text-red-700'
                    : s.on
                      ? 'text-lg text-accent-700'
                      : 'text-lg text-slate-500'
                }`}
              >
                {s.value ? s.value : '--:--'}
              </p>
            </li>
          ))}
        </ol>

        {/* One primary action per step */}
        <div className="mt-4">
          {todayLeave && !hasClockedIn ? (
            <div className="flex items-center gap-3 rounded-2xl bg-sky-50 p-4 ring-1 ring-sky-200">
              <CalendarOff className="h-6 w-6 shrink-0 text-sky-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-sky-900">
                  Hari ini tercatat {todayRecord.remark}
                </p>
                <p className="text-xs text-sky-700">
                  Pengajuan Anda telah disetujui HR. Tidak perlu Clock In/Out.
                </p>
              </div>
            </div>
          ) : done ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-emerald-800">Absensi hari ini selesai</p>
                <p className="text-xs text-emerald-700">Terima kasih, sampai jumpa besok.</p>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={action.onClick}
                disabled={locked ? true : busy}
                aria-busy={busy}
                className={`flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-4 text-base font-semibold text-white shadow-lg transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none ${action.cls}`}
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                ) : locked ? (
                  <Lock className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ActionIcon className="h-5 w-5" aria-hidden="true" />
                )}
                {busy ? 'Memproses…' : action.label}
              </button>
              {!hasZones ? (
                <p className="mt-2 text-center text-xs text-amber-800">
                  Belum ada zona absensi aktif untuk tipe karyawan {employee.employmentType}. Hubungi HR.
                </p>
              ) : (
                !isInsideGeofence &&
                !gpsLoading && (
                  <p className="mt-2 text-center text-xs text-red-700">
                    {isDriver
                      ? 'Absen hanya bisa dilakukan di dalam radius basecamp driver yang ditentukan.'
                      : 'Absen hanya bisa dilakukan di dalam radius kantor.'}
                  </p>
                )
              )}
            </>
          )}
        </div>
      </section>

      {/* Quick actions */}
      <section className={`mt-4 grid gap-3 ${canOvertime ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          className="group flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition-colors duration-200 hover:border-accent-300 hover:bg-accent-50/50"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-800 transition-colors duration-200 group-hover:bg-accent-600 group-hover:text-white">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold leading-tight text-brand-900">Riwayat Absensi</span>
        </button>

        {/* Tersedia untuk semua peserta aktif termasuk Magang */}
        <button
          type="button"
          onClick={() => setShowLeaveModal(true)}
          className="group flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition-colors duration-200 hover:border-accent-300 hover:bg-accent-50/50"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition-colors duration-200 group-hover:bg-accent-600 group-hover:text-white">
            <CalendarOff className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold leading-tight text-brand-900">Ajukan Izin</span>
        </button>

        {/* Magang cannot request overtime (also enforced by the API) */}
        {canOvertime && (
          <button
            type="button"
            onClick={openNewOvertimeModal}
            className="group flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition-colors duration-200 hover:border-accent-300 hover:bg-accent-50/50"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-700 transition-colors duration-200 group-hover:bg-accent-600 group-hover:text-white">
              <Clock4 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold leading-tight text-brand-900">Ajukan Lembur</span>
          </button>
        )}
      </section>

      {/* Recent activity */}
      <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-brand-900">Aktivitas Terakhir</h3>
          {employeeRecords.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              className="flex min-h-[44px] items-center gap-0.5 text-sm font-semibold text-accent-700 hover:text-accent-800"
            >
              Lihat semua
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">Belum ada absensi. Mulai dengan Clock In hari ini.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {recent.map((rec) => {
              const leave = isLeaveRecord(rec);
              const absent = isAbsentRecord(rec);
              const noClockIn = isNoClockInRecord(rec);
              const noClockOut = isNoClockOutRecord(rec);
              const earlyOut = isEarlyOutRecord(rec);
              const missingIn = absent ? true : noClockIn;
              const missingOut = absent ? true : noClockOut;
              const inLabel = rec.actualIn ? rec.actualIn : missingIn ? 'No Clock In' : '--:--';
              const outLabel = rec.actualOut ? rec.actualOut : missingOut ? 'No Clock Out' : '--:--';

              return (
                <li key={rec.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{shortDate(rec.date)}</p>
                    <p
                      className={`text-xs ${
                        leave
                          ? 'text-slate-500'
                          : absent
                            ? 'font-mono text-red-600'
                            : 'font-mono text-slate-600'
                      }`}
                    >
                      {leave ? `${rec.remark} disetujui HR` : `${inLabel} → ${outLabel}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <StatusBadge status={rec.remark} />
                    {noClockIn && rec.remark !== 'No Clock In' && (
                      <StatusBadge status="No Clock In" />
                    )}
                    {noClockOut && rec.remark !== 'No Clock Out' && (
                      <StatusBadge status="No Clock Out" />
                    )}
                    {earlyOut && rec.remark !== 'Early Out' && (
                      <StatusBadge status="Early Out" />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Riwayat pengajuan izin */}
      <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-brand-900">Riwayat Pengajuan Izin</h3>
          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            className="text-xs font-semibold text-accent-700 hover:text-accent-800"
          >
            + Ajukan baru
          </button>
        </div>

        {recentLeaves.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">Belum ada pengajuan izin.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {recentLeaves.map((req) => {
              const sDate = String(req.start_date ? req.start_date : '').slice(0, 10);
              const eDate = String(req.end_date ? req.end_date : '').slice(0, 10);
              return (
                <li key={req.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={req.leave_type} />
                        <span className="text-xs font-semibold text-slate-800">
                          {sDate === eDate ? shortDate(sDate) : `${shortDate(sDate)} – ${shortDate(eDate)}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{req.total_days} hari kerja</p>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-700">{req.reason}</p>
                  {req.admin_note && (
                    <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200/70">
                      <span className="font-semibold text-slate-700">Catatan HR:</span> {req.admin_note}
                    </p>
                  )}
                  {req.attachment_name && (
                    <div className="mt-1.5">
                      {!USE_MOCK && req.attachment_path ? (
                        <button
                          type="button"
                          disabled={openingFileId === req.id}
                          onClick={() => openMyAttachment(req)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-accent-700 hover:underline disabled:opacity-50"
                        >
                          {openingFileId === req.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Paperclip className="h-3 w-3" aria-hidden="true" />
                          )}
                          {req.attachment_name}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Paperclip className="h-3 w-3" aria-hidden="true" />
                          {req.attachment_name}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Riwayat pengajuan lembur (khusus non-Magang) */}
      {canOvertime && (
        <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-brand-900">Riwayat Pengajuan Lembur</h3>
            <button
              type="button"
              onClick={openNewOvertimeModal}
              className="text-xs font-semibold text-accent-700 hover:text-accent-800"
            >
              + Ajukan baru
            </button>
          </div>

          {recentOvertimes.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">Belum ada pengajuan lembur.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {recentOvertimes.map((req) => {
                const otDate = String(req.overtime_date ? req.overtime_date : '').slice(0, 10);
                const isLatestRejected =
                  req.status === 'Rejected' && latestRejectedIdByDate.get(otDate) === req.id;
                const hasActiveOnSameDate = isLatestRejected && activeOvertimeDates.has(otDate);
                const canResubmit = isLatestRejected && !hasActiveOnSameDate;

                return (
                  <li key={req.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800">{shortDate(otDate)}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-600">
                          {hhmm(req.start_time)} – {hhmm(req.end_time)} ·{' '}
                          {formatOtHours(req.duration_minutes)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <StatusBadge status={req.status} />
                        {req.status !== 'Pending' && req.reviewer?.name && (
                          <span className="text-[11px] text-slate-500">
                            oleh {req.reviewer.name}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 whitespace-pre-line break-words text-xs text-slate-700">
                      {req.reason}
                    </p>

                    {req.status === 'Rejected' && req.admin_note && (
                      <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
                        <p className="font-semibold">Alasan / Saran HR:</p>
                        <p className="mt-0.5 whitespace-pre-line break-words">{req.admin_note}</p>
                      </div>
                    )}

                    {canResubmit && (
                      <button
                        type="button"
                        onClick={() => openResubmitOvertimeModal(req)}
                        className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-accent-300 bg-accent-50 px-3 text-xs font-semibold text-accent-800 transition-colors duration-200 hover:bg-accent-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Ajukan Ulang
                      </button>
                    )}

                    {hasActiveOnSameDate && (
                      <p className="mt-2 text-[11px] text-slate-500">
                        Sudah ada pengajuan aktif (Pending/Approved) untuk tanggal ini.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Geofence simulator: demo mode only */}
      {USE_MOCK && hasZones && (
        <section className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-3.5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Simulator Geofence (demo)
          </p>
          <div className={`grid gap-2 ${allowedZones.length > 1 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
            {allowedZones.length > 1 ? (
              allowedZones.map((zone) => {
                const isSelected = isInsideGeofence && mockZoneCode === zone.code;
                return (
                  <button
                    key={zone.code}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => applyMockInside(zone)}
                    className={`min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Di {zone.name.split(' ').slice(0, 2).join(' ')}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                aria-pressed={isInsideGeofence}
                onClick={() => applyMockInside(allowedZones[0])}
                className={`min-h-[44px] rounded-lg px-3 text-sm font-medium transition-colors duration-200 ${
                  isInsideGeofence
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Di dalam radius
              </button>
            )}
            <button
              type="button"
              aria-pressed={!isInsideGeofence}
              onClick={applyMockOutside}
              className={`min-h-[44px] rounded-lg px-3 text-xs font-medium transition-colors duration-200 sm:text-sm ${
                !isInsideGeofence
                  ? 'bg-red-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Di luar radius
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Tanggal aktif: {formatDateISO(now)}</p>
        </section>
      )}

      <AttendanceHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        employee={employee}
        records={employeeRecords}
      />

      <OvertimeRequestModal
        isOpen={showOvertimeModal}
        onClose={closeOvertimeModal}
        onSubmit={onSubmitOvertime}
        defaultStart={employee.shiftOut}
        initialData={resubmitOvertime}
      />

      <LeaveRequestModal
        isOpen={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        onSubmit={onSubmitLeave}
      />
    </main>
  );
}