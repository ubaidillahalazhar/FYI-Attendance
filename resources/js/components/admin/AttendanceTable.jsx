import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { ATTENDANCE_HEADERS } from '../../utils/exportExcel';

const NAME_COL = 2; // index of 'Employee Name' in ATTENDANCE_HEADERS: stays visible on horizontal scroll
const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);

function formatAdjustmentTooltip(adj, editCount) {
  if (!adj) return 'Jam presensi pernah dikoreksi HR.';
  const editor = adj.editorName || 'HR';
  const inChange = `${adj.oldActualIn || '-'} → ${adj.newActualIn || '-'}`;
  const outChange = `${adj.oldActualOut || '-'} → ${adj.newActualOut || '-'}`;
  const countText = editCount > 1 ? ` (${editCount}x)` : '';
  const reasonText = adj.reason ? ` · Alasan: ${adj.reason}` : '';
  return `Koreksi HR${countText} oleh ${editor} (In: ${inChange}, Out: ${outChange})${reasonText}`;
}

export default function AttendanceTable({
  records,
  onSelectEmployee,
  onResetFilters,
  onEditRecord,
  onDeleteRecord,
}) {
  const showActions = Boolean(onEditRecord || onDeleteRecord);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="custom-scrollbar max-h-[65vh] overflow-auto">
        <table className="min-w-max border-separate border-spacing-0 text-left text-sm tabular-nums">
          <thead>
            <tr>
              {ATTENDANCE_HEADERS.map((header, i) => (
                <th
                  key={header}
                  scope="col"
                  className={`sticky top-0 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 ${
                    i === NAME_COL ? 'left-0 z-20 border-r' : 'z-10'
                  }`}
                >
                  {header}
                </th>
              ))}
              {showActions && (
                <th
                  scope="col"
                  className="sticky right-0 top-0 z-20 whitespace-nowrap border-b border-l border-slate-200 bg-slate-50 px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Aksi
                </th>
              )}
            </tr>
          </thead>

          <tbody className="bg-white [&_td]:border-b [&_td]:border-slate-100">
            {records.length === 0 ? (
              <tr>
                <td
                  colSpan={ATTENDANCE_HEADERS.length + (showActions ? 1 : 0)}
                  className="px-6 py-12 text-left text-sm text-slate-600 sm:text-center"
                >
                  <p className="font-medium text-slate-700">No attendance records found.</p>
                  {onResetFilters ? (
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-3 inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors duration-200 hover:bg-slate-100"
                    >
                      Clear filters
                    </button>
                  ) : (
                    <p className="mt-1">Records appear here once peserta clock in.</p>
                  )}
                </td>
              </tr>
            ) : (
              records.map((row, index) => {
                const isLeave = LEAVE_STATUSES.has(row.remark);
                const isAbsent = row.remark === 'Absent';
                const isNoClockIn = !isLeave && !isAbsent && Boolean(row.isNoClockIn || row.remark === 'No Clock In');
                const isNoClockOut = !isLeave && !isAbsent && Boolean(row.isNoClockOut || row.remark === 'No Clock Out');
                const isEarlyOut = !isLeave && !isAbsent && Boolean(row.isEarlyOut || row.remark === 'Early Out');
                const earlyOutMinutes = isLeave || isAbsent ? 0 : Number(row.earlyOutMinutes || 0);
                const isEdited = Boolean(row.isEdited);

                return (
                  <tr key={row.id} className="group">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500 group-hover:bg-accent-50/60">{index + 1}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-700 group-hover:bg-accent-50/60">
                      {row.employeeNo}
                    </td>
                    <td className="sticky left-0 z-[1] whitespace-nowrap border-r bg-white px-4 py-3 group-hover:bg-accent-50">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(row.employeeId)}
                        className="rounded font-semibold text-accent-700 underline decoration-accent-300 underline-offset-2 transition-colors duration-200 hover:text-brand-900 hover:decoration-brand-900"
                      >
                        {row.employeeName}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700 group-hover:bg-accent-50/60">
                      {row.date}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700 group-hover:bg-accent-50/60">{row.position}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700 group-hover:bg-accent-50/60">{row.shiftName}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 group-hover:bg-accent-50/60">
                      {row.shiftIn}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 group-hover:bg-accent-50/60">
                      {row.shiftOut}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono group-hover:bg-accent-50/60 ${
                        row.actualIn
                          ? 'font-semibold text-slate-900'
                          : isAbsent || isNoClockIn
                          ? 'text-xs font-medium text-rose-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.actualIn || (isAbsent || isNoClockIn ? 'No Clock In' : '-')}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono group-hover:bg-accent-50/60 ${
                        row.actualOut
                          ? 'font-semibold text-slate-900'
                          : isAbsent || isNoClockOut
                          ? 'text-xs font-medium text-rose-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.actualOut || (isAbsent || isNoClockOut ? 'No Clock Out' : '-')}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono font-medium group-hover:bg-accent-50/60 ${
                        isLeave || isAbsent || isNoClockIn
                          ? 'text-slate-400'
                          : row.minuteIn > 0
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {isLeave || isAbsent || isNoClockIn
                        ? '-'
                        : row.minuteIn > 0
                        ? `+${row.minuteIn}`
                        : row.minuteIn}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono font-medium group-hover:bg-accent-50/60 ${
                        isLeave || isAbsent || isNoClockOut
                          ? 'text-slate-400'
                          : row.minuteOut < 0
                          ? 'text-rose-600'
                          : 'text-slate-700'
                      }`}
                    >
                      {isLeave || isAbsent || isNoClockOut
                        ? '-'
                        : row.minuteOut > 0
                        ? `+${row.minuteOut}`
                        : row.minuteOut}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono group-hover:bg-accent-50/60 ${
                        isLeave || isAbsent ? 'text-slate-400' : 'text-slate-700'
                      }`}
                    >
                      {isLeave || isAbsent ? '-' : row.actualWorkingMinute}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-500 group-hover:bg-accent-50/60">
                      {row.shiftScheduleMinute}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 group-hover:bg-accent-50/60">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={row.remark} />
                        {isEarlyOut && row.remark !== 'Early Out' && (
                          <StatusBadge status="Early Out" />
                        )}
                        {isEdited &&
                          (onEditRecord ? (
                            <button
                              type="button"
                              onClick={() => onEditRecord(row)}
                              title={formatAdjustmentTooltip(row.latestAdjustment, row.editCount)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-600/20 transition hover:bg-accent-100"
                            >
                              <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>Koreksi HR{row.editCount > 1 ? ` · ${row.editCount}x` : ''}</span>
                            </button>
                          ) : (
                            <span
                              title={formatAdjustmentTooltip(row.latestAdjustment, row.editCount)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700 ring-1 ring-inset ring-accent-600/20"
                            >
                              <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>Koreksi HR{row.editCount > 1 ? ` · ${row.editCount}x` : ''}</span>
                            </span>
                          ))}
                      </div>
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 font-mono font-medium group-hover:bg-accent-50/60 ${
                        earlyOutMinutes > 0 ? 'text-rose-600' : 'text-slate-400'
                      }`}
                    >
                      {earlyOutMinutes > 0 ? earlyOutMinutes : 0}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 group-hover:bg-accent-50/60">
                      {isEarlyOut ? (
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                          Ya
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">Tidak</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-600 group-hover:bg-accent-50/60" title={row.overtimeReason}>
                      {row.overtimeReason || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 group-hover:bg-accent-50/60">
                      {row.overtimeStart || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-600 group-hover:bg-accent-50/60">
                      {row.overtimeEnd || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-accent-700 group-hover:bg-accent-50/60">
                      {row.overtimeMinutes}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-accent-800 group-hover:bg-accent-50/60">
                      {Number(row.overtimeHours).toFixed(2)}
                    </td>
                    {showActions && (
                      <td className="sticky right-0 z-[1] whitespace-nowrap border-l border-l-slate-200 bg-white px-3 py-3 text-center group-hover:bg-accent-50">
                        <div className="flex items-center justify-center gap-1.5">
                          {onEditRecord && (
                            <button
                              type="button"
                              onClick={() => onEditRecord(row)}
                              aria-label={`Edit jam presensi ${row.employeeName} tanggal ${row.date}`}
                              title="Koreksi jam presensi"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-accent-600 hover:bg-accent-50 hover:text-accent-700"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          {onDeleteRecord && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(row)}
                              aria-label={`Hapus presensi ${row.employeeName} tanggal ${row.date}`}
                              title="Hapus data presensi"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}