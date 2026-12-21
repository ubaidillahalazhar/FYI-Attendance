import React from 'react';

const STYLES = {
  Present: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Working: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Overtime: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  Late: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  'Late & Overtime': 'bg-orange-50 text-orange-700 ring-orange-600/20',
  'Early Out': 'bg-rose-50 text-rose-700 ring-rose-600/20',
  'No Clock In': 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20',
  'No Clock Out': 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Absent: 'bg-red-50 text-red-700 ring-red-600/20',
  // leave types
  Izin: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  Sakit: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  Cuti: 'bg-cyan-50 text-cyan-700 ring-cyan-600/20',
  // approval statuses
  Pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Rejected: 'bg-red-50 text-red-700 ring-red-600/20',
  // employment type
  Outsourcing: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Magang: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  Driver: 'bg-lime-50 text-lime-700 ring-lime-600/20',
};

export default function StatusBadge({ status }) {
  if (!status) return null;
  const style = STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-600/20';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}
    >
      {status}
    </span>
  );
}