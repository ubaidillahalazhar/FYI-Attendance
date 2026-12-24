import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, RefreshCw, X } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import PageHeader from '../common/PageHeader';
import { overtimeApi, USE_MOCK } from '../../services/api';

const TABS = ['Pending', 'Approved', 'Rejected', 'All'];

export default function OvertimeApprovals({ onRefreshRecords, onShowToast }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(!USE_MOCK);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [tab, setTab] = useState('Pending');

  // Modal penolakan wajib isi catatan/alasan evaluasi HR
  const [rejectTarget, setRejectTarget] = useState(null);
  const [adminNote, setAdminNote] = useState('');
  const [rejectError, setRejectError] = useState('');

  const fetchList = async () => {
    const res = await overtimeApi.list();
    setItems(Array.isArray(res.data) ? res.data : []);
  };

  useEffect(() => {
    if (USE_MOCK) return; // ponytail: mock mode has no OT request store; approvals need the API
    fetchList()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const closeRejectModal = () => {
    if (busyId !== null) return;
    setRejectTarget(null);
    setAdminNote('');
    setRejectError('');
  };

  useEffect(() => {
    if (!rejectTarget) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && busyId === null) {
        setRejectTarget(null);
        setAdminNote('');
        setRejectError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rejectTarget, busyId]);

  const handleRefresh = async () => {
    if (USE_MOCK) return;
    setRefreshing(true);
    setError('');
    try {
      const tasks = [fetchList()];
      if (onRefreshRecords) tasks.push(onRefreshRecords());
      await Promise.all(tasks);
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleApprove = async (it) => {
    setBusyId(it.id);
    setError('');
    try {
      const res = await overtimeApi.updateStatus(it.id, {
        status: 'Approved',
        admin_note: null,
      });
      const updated = res?.data
        ? res.data
        : { ...it, status: 'Approved', admin_note: null };
      setItems((prev) => prev.map((row) => (row.id === it.id ? updated : row)));
      if (onRefreshRecords) await onRefreshRecords();
      if (onShowToast) {
        onShowToast(res?.message ? res.message : 'Overtime disetujui.', 'success', 5000);
      }
    } catch (err) {
      setError(err.message);
      if (onShowToast) onShowToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openRejectModal = (it) => {
    setError('');
    setRejectError('');
    setAdminNote('');
    setRejectTarget(it);
  };

  const confirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;

    const trimmed = adminNote.trim();
    if (!trimmed) {
      setRejectError('Catatan/alasan penolakan wajib diisi agar peserta bisa mengajukan ulang.');
      return;
    }

    setBusyId(rejectTarget.id);
    setRejectError('');
    setError('');
    try {
      const res = await overtimeApi.updateStatus(rejectTarget.id, {
        status: 'Rejected',
        admin_note: trimmed,
      });
      const updated = res?.data
        ? res.data
        : { ...rejectTarget, status: 'Rejected', admin_note: trimmed };
      setItems((prev) => prev.map((row) => (row.id === rejectTarget.id ? updated : row)));
      setRejectTarget(null);
      setAdminNote('');
      if (onRefreshRecords) await onRefreshRecords();
      if (onShowToast) {
        onShowToast(
          res?.message ? res.message : 'Overtime ditolak beserta catatan evaluasi.',
          'success',
          5000
        );
      }
    } catch (err) {
      setRejectError(err.message);
      if (onShowToast) onShowToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const minRejectedIdByKey = useMemo(() => {
    const map = new Map();
    items.forEach((row) => {
      if (row.status !== 'Rejected') return;
      if (!row.employee_id) return;
      const key = `${row.employee_id}_${String(row.overtime_date).slice(0, 10)}`;
      const currentMin = map.get(key);
      if (currentMin === undefined ? true : row.id < currentMin) {
        map.set(key, row.id);
      }
    });
    return map;
  }, [items]);

  const isResubmission = (row) => {
    if (!row.employee_id) return false;
    const key = `${row.employee_id}_${String(row.overtime_date).slice(0, 10)}`;
    const minRejectedId = minRejectedIdByKey.get(key);
    return minRejectedId !== undefined ? row.id > minRejectedId : false;
  };

  const hhmm = (t) => (t ? String(t).slice(0, 5) : '-');
  const formatHours = (minutes) => {
    const safeMin = Number(minutes ? minutes : 0);
    return `${(safeMin / 60).toFixed(2)}h`;
  };
  const count = (t) => (t === 'All' ? items.length : items.filter((it) => it.status === t).length);
  const shown = tab === 'All' ? items : items.filter((it) => it.status === tab);

  const getTabBadgeCls = (t) => {
    if (tab === t) return 'bg-white/15';
    if (t === 'Pending' && count(t) > 0) return 'bg-amber-100 text-amber-800';
    return 'bg-slate-100';
  };

  return (
    <div>
      <PageHeader
        title="Overtime Approvals"
        description={
          USE_MOCK
            ? 'Available in API mode only (VITE_USE_MOCK=false).'
            : "Jam lembur yang disetujui akan ditambahkan ke catatan kehadiran harian. Penolakan akan menghapus data lembur dan memerlukan catatan."
        }
      >
        {!USE_MOCK && (
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors duration-200 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        )}
      </PageHeader>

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
            <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${getTabBadgeCls(t)}`}>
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
                  {tab === 'Pending'
                    ? 'No requests waiting for approval.'
                    : `No ${tab.toLowerCase()} requests.`}
                </td>
              </tr>
            )}
            {shown.map((it) => {
              const isBusy = busyId === it.id;
              const approveDisabled = isBusy ? true : it.status === 'Approved';
              const rejectDisabled = isBusy ? true : it.status === 'Rejected';
              const resubmitted = isResubmission(it);

              return (
                <tr key={it.id} className="transition-colors duration-150 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <p className="font-mono text-slate-800">
                      {String(it.overtime_date).slice(0, 10)}
                    </p>
                    {resubmitted && (
                      <span className="mt-1 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
                        Pengajuan Ulang
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <p className="font-medium text-brand-900">{it.employee?.name}</p>
                    <p className="font-mono text-xs text-slate-500">{it.employee?.employee_no}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-slate-700">
                    {hhmm(it.start_time)} &ndash; {hhmm(it.end_time)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-slate-700">
                    {formatHours(it.duration_minutes)}
                  </td>
                  <td className="max-w-xs px-4 py-3 align-top text-slate-700">
                    <p className="whitespace-pre-line break-words">{it.reason}</p>
                    {it.status === 'Rejected' && it.admin_note && (
                      <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
                        <span className="font-semibold">Catatan HR:</span>{' '}
                        <span className="whitespace-pre-line break-words">{it.admin_note}</span>
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <StatusBadge status={it.status} />
                    {it.reviewer?.name && (
                      <p className="mt-1 text-xs text-slate-500">oleh {it.reviewer.name}</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={approveDisabled}
                        onClick={() => handleApprove(it)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={rejectDisabled}
                        onClick={() => openRejectModal(it)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal catatan/alasan penolakan (muncul hanya saat Reject) */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ot-reject-title"
          onClick={closeRejectModal}
        >
          <form
            onSubmit={confirmReject}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="ot-reject-title" className="text-base font-bold text-brand-900">
                  Tolak Pengajuan Lembur
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {rejectTarget.employee?.name} ·{' '}
                  {String(rejectTarget.overtime_date).slice(0, 10)} ·{' '}
                  {hhmm(rejectTarget.start_time)}&ndash;{hhmm(rejectTarget.end_time)} (
                  {formatHours(rejectTarget.duration_minutes)})
                </p>
              </div>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={closeRejectModal}
                aria-label="Tutup"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200/80">
              <span className="font-semibold text-slate-700">Alasan peserta:</span>{' '}
              {rejectTarget.reason}
            </div>

            <div className="mt-4">
              <label
                htmlFor="ot-admin-note"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Catatan / Saran Perbaikan <span className="text-red-600">*</span>
              </label>
              <textarea
                id="ot-admin-note"
                rows={4}
                required
                autoFocus
                maxLength={500}
                value={adminNote}
                onChange={(e) => {
                  setAdminNote(e.target.value);
                  if (rejectError) setRejectError('');
                }}
                placeholder="Contoh: Jam selesai tidak sesuai jadwal shift atau alasan kurang spesifik. Silakan revisi dan ajukan ulang."
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Wajib diisi; akan tampil di riwayat peserta.
                </p>
                <p className="text-xs text-slate-400">{adminNote.length}/500</p>
              </div>
            </div>

            {rejectError && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {rejectError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={closeRejectModal}
                className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyId !== null}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {busyId !== null && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Tolak Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
