import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Briefcase,
  Mail,
  Clock,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { exportAttendanceToExcel } from '../../utils/exportExcel';

const isAbsentRecord = (r) => r.remark === 'Absent';
const isNoClockInRecord = (r) =>
  !isAbsentRecord(r) && Boolean(r.isNoClockIn || r.remark === 'No Clock In');
const isNoClockOutRecord = (r) =>
  !isAbsentRecord(r) && Boolean(r.isNoClockOut || r.remark === 'No Clock Out');
const isEarlyOutRecord = (r) =>
  !isAbsentRecord(r) && !isNoClockOutRecord(r) && Boolean(r.isEarlyOut || r.remark === 'Early Out');

const formatEarlyOut = (minutes) => {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `-${h}h ${m}m`;
  if (h > 0) return `-${h}h`;
  return `-${m}m`;
};

function formatAdjustmentTooltip(adj, editCount) {
  if (!adj) return 'Jam presensi pernah dikoreksi HR.';
  const editor = adj.editorName || 'HR';
  const inChange = `${adj.oldActualIn || '-'} → ${adj.newActualIn || '-'}`;
  const outChange = `${adj.oldActualOut || '-'} → ${adj.newActualOut || '-'}`;
  const countText = editCount > 1 ? ` (${editCount}x)` : '';
  const reasonText = adj.reason ? ` · Alasan: ${adj.reason}` : '';
  return `Koreksi HR${countText} oleh ${editor} (In: ${inChange}, Out: ${outChange})${reasonText}`;
}

export default function EmployeeProfileDrawer({
  employee,
  records,
  onClose,
  onEditRecord,
  onDeleteRecord,
  onAddAdjustment,
  onShowToast,
  disableEscape = false,
}) {
  const closeRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const showActions = Boolean(onEditRecord || onDeleteRecord);

  // Move focus into the dialog when it opens or switches employee
  useEffect(() => {
    if (!employee) return;
    closeRef.current?.focus();
  }, [employee?.id]);

  // Esc closes drawer only when no modal is open on top of it
  useEffect(() => {
    if (!employee || disableEscape) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [employee, disableEscape, onClose]);

  if (!employee) return null;

  const workDays = records.filter((r) => !isAbsentRecord(r)).length;
  const absentDays = records.filter(isAbsentRecord).length;
  const noClockOutDays = records.filter(isNoClockOutRecord).length;
  const totalWorkingHours = (
    records.reduce(
      (sum, r) => sum + (isAbsentRecord(r) ? 0 : Number(r.actualWorkingMinute || 0)),
      0
    ) / 60
  ).toFixed(1);
  const totalOvertimeHours = records
    .reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0)
    .toFixed(2);
  const lateDays = records.filter(
    (r) => !isAbsentRecord(r) && !isNoClockInRecord(r) && r.minuteIn > 0
  ).length;
  const earlyOutDays = records.filter(isEarlyOutRecord).length;

  const handleDownloadIndividualExcel = async () => {
    if (exporting || records.length === 0) return;
    setExporting(true);
    try {
      const safeName = 
        employee.name
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'karyawan';

      await exportAttendanceToExcel(
        records,
        `1-month-attendance-${employee.employeeNo}-${safeName}.xlsx`,
        {
          title: `RIWAYAT PRESENSI — ${employee.name.toUpperCase()}`,
          sheetName: employee.employeeNo || 'Riwayat Presensi',
          employee,
        }
      );
    } catch (err) {
      if (onShowToast) {
        onShowToast(err?.message || 'Gagal mengunduh file Excel.', 'error');
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm">
      {/* Backdrop click closes drawer */}
      <div className="flex-1" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="border-b border-slate-200 bg-brand-900 px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-600 text-base font-bold text-white ring-2 ring-white/25">
                {employee.avatarInitials}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="drawer-title" className="text-lg font-bold">
                    {employee.name}
                  </h2>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs text-accent-300">
                    {employee.employeeNo}
                  </span>
                  <StatusBadge status={employee.employmentType} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 text-accent-400" />
                    {employee.position} &middot; {employee.department}
                  </span>
                  <span className="flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-accent-400" />
                    {employee.email}
                  </span>
                </div>
              </div>
            </div>

            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Metrics + Actions */}
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-brand-900">
                <CalendarDays className="h-4 w-4 text-accent-600" />
                1-Month Attendance History
              </h3>
              <p className="text-xs text-slate-500">
                Default Shift: {employee.shiftName} ({employee.shiftIn} &ndash; {employee.shiftOut})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onAddAdjustment && (
                <button
                  type="button"
                  onClick={() => onAddAdjustment(employee)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-accent-600 hover:bg-accent-50 hover:text-accent-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Input Manual
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadIndividualExcel}
                disabled={exporting || records.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-accent-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-accent-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                {exporting ? 'Exporting...' : 'Download as Excel'}
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Work Days</p>
              <p className="mt-0.5 text-lg font-bold text-brand-900">{workDays}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Absent</p>
              <p className="mt-0.5 text-lg font-bold text-red-600">{absentDays}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">No Clock Out</p>
              <p className="mt-0.5 text-lg font-bold text-indigo-600">{noClockOutDays}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Working Hrs</p>
              <p className="mt-0.5 text-lg font-bold text-brand-900">{totalWorkingHours}h</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Late Days</p>
              <p className="mt-0.5 text-lg font-bold text-amber-600">{lateDays}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Early Out</p>
              <p className="mt-0.5 text-lg font-bold text-rose-600">{earlyOutDays}</p>
            </div>
            <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">Overtime</p>
              <p className="mt-0.5 text-lg font-bold text-accent-700">{totalOvertimeHours}h</p>
            </div>
          </div>
        </div>

        {/* 1-Month Table */}
        <div className="custom-scrollbar flex-1 overflow-y-auto px-6 py-4">
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Date</th>
                  <th className="px-3.5 py-2.5 font-semibold">In / Out</th>
                  <th className="px-3.5 py-2.5 font-semibold">Min In</th>
                  <th className="px-3.5 py-2.5 font-semibold">Work Min</th>
                  <th className="px-3.5 py-2.5 font-semibold">OT (Hrs)</th>
                  <th className="px-3.5 py-2.5 font-semibold">Remark</th>
                  {showActions && (
                    <th className="px-3.5 py-2.5 text-center font-semibold">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {records.length === 0 && (
                  <tr>
                    <td
                      colSpan={showActions ? 7 : 6}
                      className="px-3.5 py-8 text-center text-slate-500"
                    >
                      Belum ada riwayat presensi yang tercatat.
                    </td>
                  </tr>
                )}
                {records.map((rec) => {
                  const absent = isAbsentRecord(rec);
                  const noClockIn = isNoClockInRecord(rec);
                  const noClockOut = isNoClockOutRecord(rec);
                  const earlyOut = isEarlyOutRecord(rec);
                  const isEdited = Boolean(rec.isEdited);
                  const inLabel = rec.actualIn || (absent || noClockIn ? 'No Clock In' : '--:--');
                  const outLabel =
                    rec.actualOut || (absent || noClockOut ? 'No Clock Out' : '--:--');

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-medium text-slate-800">
                        {rec.date}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3.5 py-2.5 font-mono ${absent ? 'text-red-600' : 'text-slate-700'}`}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Clock
                            className={`h-3 w-3 ${absent ? 'text-red-400' : 'text-slate-400'}`}
                          />
                          <span>
                            {inLabel} &rarr; {outLabel}
                          </span>
                        </div>
                        {earlyOut && rec.earlyOutMinutes > 0 && (
                          <div className="mt-0.5 text-[11px] font-medium text-rose-600">
                            {formatEarlyOut(rec.earlyOutMinutes)} early
                          </div>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3.5 py-2.5 font-mono font-medium ${
                          absent || noClockIn
                            ? 'text-slate-400'
                            : rec.minuteIn > 0
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                        }`}
                      >
                        {absent || noClockIn
                          ? '-'
                          : rec.minuteIn > 0
                            ? `+${rec.minuteIn}`
                            : rec.minuteIn}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3.5 py-2.5 font-mono ${absent ? 'text-slate-400' : 'text-slate-700'}`}
                      >
                        {absent ? '-' : `${rec.actualWorkingMinute}m`}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-semibold text-accent-700">
                        {rec.overtimeHours > 0 ? `${rec.overtimeHours}h` : '-'}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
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
                          {isEdited &&
                            (onEditRecord ? (
                              <button
                                type="button"
                                onClick={() => onEditRecord(rec)}
                                title={formatAdjustmentTooltip(rec.latestAdjustment, rec.editCount)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-600/20 transition hover:bg-accent-100"
                              >
                                <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>
                                  Koreksi HR{rec.editCount > 1 ? ` · ${rec.editCount}x` : ''}
                                </span>
                              </button>
                            ) : (
                              <span
                                title={formatAdjustmentTooltip(rec.latestAdjustment, rec.editCount)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-600/20"
                              >
                                <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>
                                  Koreksi HR{rec.editCount > 1 ? ` · ${rec.editCount}x` : ''}
                                </span>
                              </span>
                            ))}
                        </div>
                      </td>
                      {showActions && (
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {onEditRecord && (
                              <button
                                type="button"
                                onClick={() => onEditRecord(rec)}
                                aria-label={`Edit jam presensi tanggal ${rec.date}`}
                                title="Koreksi jam presensi"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 transition hover:border-accent-600 hover:bg-accent-50 hover:text-accent-700"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            {onDeleteRecord && (
                              <button
                                type="button"
                                onClick={() => onDeleteRecord(rec)}
                                aria-label={`Hapus presensi tanggal ${rec.date}`}
                                title="Hapus data presensi"
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-300 bg-white px-2 text-[11px] font-semibold text-red-700 transition hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}