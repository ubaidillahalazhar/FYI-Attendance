import React from 'react';
import { X } from 'lucide-react';
import Sheet from '../common/Sheet';
import StatusBadge from '../common/StatusBadge';

const dayLabel = (iso) => {
  const d = new Date(`${iso}T00:00`);
  return {
    day: d.toLocaleDateString('id-ID', { day: '2-digit' }),
    month: d.toLocaleDateString('id-ID', { month: 'short' }),
    weekday: d.toLocaleDateString('id-ID', { weekday: 'long' }),
  };
};

const isEarlyOutRecord = (r) => Boolean(r.isEarlyOut || r.remark === 'Early Out');

const formatEarlyOut = (minutes) => {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `-${h}j ${m}m`;
  if (h > 0) return `-${h}j`;
  return `-${m}m`;
};

export default function AttendanceHistoryModal({ isOpen, onClose, employee, records }) {
  const late = records.filter((r) => r.minuteIn > 0).length;
  const earlyOutCount = records.filter(isEarlyOutRecord).length;
  const otHours = records.reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0);

  return (
    <Sheet open={isOpen} onClose={onClose} labelledBy="history-title" className="sm:max-w-lg">
      <div className="flex max-h-[88vh] flex-col">
        <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div>
            <h2 id="history-title" className="text-lg font-bold text-brand-900">Riwayat Absensi</h2>
            <p className="text-sm text-slate-600">{employee.name} · {employee.employeeNo}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors duration-200 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <dl className="mx-5 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {[
            { label: 'Hari hadir', value: records.length, cls: 'text-brand-900' },
            { label: 'Terlambat', value: late, cls: 'text-amber-700' },
            { label: 'Pulang cepat', value: earlyOutCount, cls: 'text-rose-700' },
            { label: 'Lembur', value: `${otHours.toFixed(1)} j`, cls: 'text-accent-700' },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-slate-50 px-2 py-2.5 ring-1 ring-slate-200">
              <dt className="text-xs text-slate-600">{s.label}</dt>
              <dd className={`text-lg font-bold tabular-nums ${s.cls}`}>{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="custom-scrollbar mt-3 flex-1 overflow-y-auto border-t border-slate-200 px-5">
          {records.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-600">Belum ada data absensi tercatat.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {records.map((rec) => {
                const d = dayLabel(rec.date);
                const earlyOut = isEarlyOutRecord(rec);
                const earlyOutMinutes = Number(rec.earlyOutMinutes || 0);

                return (
                  <li key={rec.id} className="flex gap-3 py-3">
                    <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-accent-50 py-1.5 text-accent-800">
                      <span className="text-lg font-bold leading-none">{d.day}</span>
                      <span className="text-xs">{d.month}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="shrink-0 text-sm font-semibold text-slate-800">{d.weekday}</p>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <StatusBadge status={rec.remark} />
                          {earlyOut && rec.remark !== 'Early Out' && (
                            <StatusBadge status="Early Out" />
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-sm tabular-nums text-slate-700">
                        <span>{rec.actualIn || '--:--'} → {rec.actualOut || '--:--'}</span>
                        {earlyOut && earlyOutMinutes > 0 && (
                          <span className="font-sans text-xs font-semibold text-rose-600">
                            {formatEarlyOut(earlyOutMinutes)} pulang cepat
                          </span>
                        )}
                        {rec.overtimeHours > 0 && (
                          <span className="font-sans text-xs font-semibold text-accent-700">
                            +{rec.overtimeHours} j lembur
                          </span>
                        )}
                      </p>
                      {rec.overtimeReason && rec.overtimeReason !== '-' && (
                        <p className="mt-0.5 truncate text-xs text-slate-600">Lembur: {rec.overtimeReason}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}