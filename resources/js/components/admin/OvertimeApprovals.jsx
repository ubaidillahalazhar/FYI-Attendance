import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import PageHeader from '../common/PageHeader';

const TABS = ['Pending', 'Approved', 'Rejected', 'All'];
import { overtimeApi, USE_MOCK } from '../../services/api';

export default function OvertimeApprovals() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(!USE_MOCK);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [tab, setTab] = useState('Pending');

  useEffect(() => {
    if (USE_MOCK) return; // ponytail: mock mode has no OT request store; approvals need the API
    overtimeApi
      .list()
      .then((res) => setItems(res.data || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const setStatus = async (id, status) => {
    setBusyId(id);
    setError('');
    try {
      await overtimeApi.updateStatus(id, status);
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status } : it)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const hhmm = (t) => (t ? t.slice(0, 5) : '-');
  const count = (t) => (t === 'All' ? items.length : items.filter((it) => it.status === t).length);
  const shown = tab === 'All' ? items : items.filter((it) => it.status === tab);

  return (
    <div>
      <PageHeader
        title="Overtime Approvals"
        description={
          USE_MOCK
            ? 'Available in API mode only (VITE_USE_MOCK=false).'
            : "Approved overtime is added to that day's attendance; rejecting removes it."
        }
      />

      <div role="tablist" aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors duration-200 ${
              tab === t
                ? 'border-brand-900 bg-brand-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t}
            <span
              className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                tab === t ? 'bg-white/15' : t === 'Pending' && count(t) ? 'bg-amber-100 text-amber-800' : 'bg-slate-100'
              }`}
            >
              {count(t)}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Employee</th>
              <th className="px-4 py-3 font-semibold">Time</th>
              <th className="px-4 py-3 font-semibold">Duration</th>
              <th className="px-4 py-3 font-semibold">Reason</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-600" aria-busy="true">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-600">
                  {tab === 'Pending' ? 'No requests waiting for approval.' : `No ${tab.toLowerCase()} requests.`}
                </td>
              </tr>
            )}
            {shown.map((it) => (
              <tr key={it.id} className="transition-colors duration-150 hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-800">
                  {String(it.overtime_date).slice(0, 10)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <p className="font-medium text-brand-900">{it.employee?.name}</p>
                  <p className="font-mono text-xs text-slate-500">{it.employee?.employee_no}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                  {hhmm(it.start_time)} &ndash; {hhmm(it.end_time)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-700">
                  {(it.duration_minutes / 60).toFixed(2)}h
                </td>
                <td className="max-w-xs px-4 py-3 text-slate-700">{it.reason}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={it.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === it.id || it.status === 'Approved'}
                      onClick={() => setStatus(it.id, 'Approved')}
                      className="inline-flex items-center gap-1 min-h-[36px] rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === it.id || it.status === 'Rejected'}
                      onClick={() => setStatus(it.id, 'Rejected')}
                      className="inline-flex items-center gap-1 min-h-[36px] rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
