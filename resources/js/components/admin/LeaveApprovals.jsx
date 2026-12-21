import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  X,
  Search,
  RefreshCw,
  Paperclip,
  Eye,
  Download,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import PageHeader from '../common/PageHeader';
import { leaveApi, USE_MOCK } from '../../services/api';

const TABS = ['Pending', 'Approved', 'Rejected', 'All'];
const LEAVE_TYPES = ['Izin', 'Sakit', 'Cuti'];

const inputCls =
  'h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 transition-colors duration-200 hover:border-slate-400 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20';

const formatRange = (start, end) => {
  const s = String(start || '').slice(0, 10);
  const e = String(end || '').slice(0, 10);
  return s === e ? s : `${s} s.d. ${e}`;
};

export default function LeaveApprovals({
  requests = [],
  onUpdateStatus,
  onRefresh,
  onRefreshRecords,
  onShowToast,
}) {
  const [tab, setTab] = useState('Pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  // Modal konfirmasi + catatan admin_note
  const [decision, setDecision] = useState(null); // { item, status }
  const [adminNote, setAdminNote] = useState('');

  // Modal preview lampiran privat (JPG/PNG/PDF)
  const [preview, setPreview] = useState(null); // { item, url, contentType }
  const [previewLoadingId, setPreviewLoadingId] = useState(null);

  const closePreview = () => {
    setPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (preview) closePreview();
        else if (decision && busyId === null) setDecision(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, decision, busyId]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const count = (t) =>
    t === 'All' ? requests.length : requests.filter((it) => it.status === t).length;

  const shown = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((it) => {
      if (tab !== 'All' && it.status !== tab) return false;
      if (typeFilter && it.leave_type !== typeFilter) return false;
      if (q) {
        const name = (it.employee?.name || '').toLowerCase();
        const empNo = (it.employee?.employee_no || '').toLowerCase();
        const reason = (it.reason || '').toLowerCase();
        if (!name.includes(q) && !empNo.includes(q) && !reason.includes(q)) return false;
      }
      return true;
    });
  }, [requests, tab, typeFilter, searchQuery]);

  const handleRefresh = async () => {
    if (!onRefresh || USE_MOCK) return;
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([onRefresh(), onRefreshRecords ? onRefreshRecords() : Promise.resolve()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const openDecisionModal = (item, status) => {
    setError('');
    setAdminNote(item.admin_note || '');
    setDecision({ item, status });
  };

  const confirmDecision = async (e) => {
    e.preventDefault();
    if (!decision) return;
    const { item, status } = decision;
    setBusyId(item.id);
    setError('');
    try {
      const result = await onUpdateStatus?.(item.id, {
        status,
        adminNote: adminNote.trim(),
      });
      if (result?.ok) {
        setDecision(null);
        setAdminNote('');
      } else if (result?.error) {
        setError(result.error);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleViewAttachment = async (item) => {
    if (USE_MOCK) {
      onShowToast?.('Preview lampiran hanya tersedia pada mode API.', 'info');
      return;
    }
    setPreviewLoadingId(item.id);
    setError('');
    try {
      const { blob, contentType } = await leaveApi.fetchAttachmentBlob(item.id);
      const url = URL.createObjectURL(blob);
      closePreview();
      setPreview({ item, url, contentType });
    } catch (err) {
      setError(err.message);
      onShowToast?.(err.message, 'error');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleDownloadAttachment = async (item) => {
    if (USE_MOCK) return;
    setPreviewLoadingId(item.id);
    setError('');
    try {
      const { blob } = await leaveApi.fetchAttachmentBlob(item.id, { download: true });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.attachment_name || `lampiran-izin-${item.id}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message);
      onShowToast?.(err.message, 'error');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const isPreviewPdf =
    preview &&
    (preview.contentType.includes('pdf') ||
      (preview.item.attachment_name || '').toLowerCase().endsWith('.pdf'));

  return (
    <div>
      <PageHeader
        title="Leave Approvals"
        description={
          USE_MOCK
            ? 'Mode demo aktif. Pengajuan izin disimpan sementara di browser.'
            : 'Izin yang disetujui otomatis disinkronkan ke laporan absensi (tanpa menimpa jam masuk/pulang).'
        }
      >
        {!USE_MOCK && onRefresh && (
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
            <span
              className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                tab === t
                  ? 'bg-white/15'
                  : t === 'Pending' && count(t)
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100'
              }`}
            >
              {count(t)}
            </span>
          </button>
        ))}
      </div>

      <div
        role="search"
        className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="leave-search" className="sr-only">
            Cari nama, nomor peserta, atau alasan
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="leave-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, nomor peserta, atau alasan..."
            className={`${inputCls} w-full pl-10`}
          />
        </div>
        <label htmlFor="leave-type-filter" className="sr-only">
          Jenis izin
        </label>
        <select
          id="leave-type-filter"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className={inputCls}
        >
          <option value="">Semua jenis</option>
          {LEAVE_TYPES.map((lt) => (
            <option key={lt} value={lt}>
              {lt}
            </option>
          ))}
        </select>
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
              <th className="px-4 py-3 font-semibold">Tanggal Izin</th>
              <th className="px-4 py-3 font-semibold">Peserta</th>
              <th className="px-4 py-3 font-semibold">Jenis</th>
              <th className="px-4 py-3 font-semibold">Alasan & Catatan</th>
              <th className="px-4 py-3 font-semibold">Bukti</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-600">
                  {tab === 'Pending'
                    ? 'Tidak ada pengajuan izin yang menunggu persetujuan.'
                    : 'Tidak ada pengajuan izin yang cocok.'}
                </td>
              </tr>
            )}
            {shown.map((it) => {
              const hasFile = Boolean(it.attachment_path || it.attachment_name);
              const isFileBusy = previewLoadingId === it.id;

              return (
                <tr key={it.id} className="transition-colors duration-150 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <p className="font-mono text-slate-800">
                      {formatRange(it.start_date, it.end_date)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {it.total_days} hari kerja
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <p className="font-medium text-brand-900">{it.employee?.name || '-'}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="font-mono text-xs text-slate-500">
                        {it.employee?.employee_no}
                      </span>
                      {it.employee?.employment_type && (
                        <StatusBadge status={it.employee.employment_type} />
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    <StatusBadge status={it.leave_type} />
                  </td>
                  <td className="max-w-xs px-4 py-3 align-top text-slate-700">
                    <p className="whitespace-pre-line break-words">{it.reason}</p>
                    {it.admin_note && (
                      <p className="mt-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">Catatan HR:</span>{' '}
                        {it.admin_note}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">
                    {!hasFile ? (
                      <span className="text-xs text-slate-400">-</span>
                    ) : USE_MOCK || !it.attachment_path ? (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                        <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                        {it.attachment_name}
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <span
                          className="inline-flex max-w-[160px] items-center gap-1 truncate text-xs text-slate-600"
                          title={it.attachment_name}
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{it.attachment_name || 'Lampiran'}</span>
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={isFileBusy}
                            onClick={() => handleViewAttachment(it)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                          >
                            {isFileBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3 w-3" aria-hidden="true" />
                            )}
                            Lihat
                          </button>
                          <button
                            type="button"
                            disabled={isFileBusy}
                            onClick={() => handleDownloadAttachment(it)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            Unduh
                          </button>
                        </div>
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
                        disabled={busyId === it.id || it.status === 'Approved'}
                        onClick={() => openDecisionModal(it, 'Approved')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === it.id || it.status === 'Rejected'}
                        onClick={() => openDecisionModal(it, 'Rejected')}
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

      {/* Modal konfirmasi Approve / Reject + catatan HR */}
      {decision && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-decision-title"
          onClick={() => busyId === null && setDecision(null)}
        >
          <form
            onSubmit={confirmDecision}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="leave-decision-title" className="text-base font-bold text-brand-900">
                  {decision.status === 'Approved' ? 'Setujui Pengajuan Izin' : 'Tolak Pengajuan Izin'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {decision.item.employee?.name} · {decision.item.leave_type} ·{' '}
                  {formatRange(decision.item.start_date, decision.item.end_date)} (
                  {decision.item.total_days} hari kerja)
                </p>
              </div>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => setDecision(null)}
                aria-label="Tutup"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4">
              <label
                htmlFor="hr-admin-note"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Catatan HR <span className="text-xs font-normal text-slate-400">(opsional)</span>
              </label>
              <textarea
                id="hr-admin-note"
                rows={3}
                maxLength={500}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={
                  decision.status === 'Approved'
                    ? 'Contoh: Semoga lekas sembuh / disetujui.'
                    : 'Contoh: Lampiran belum lengkap atau tanggal bentrok jadwal.'
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
              />
              <p className="mt-1 text-right text-xs text-slate-400">{adminNote.length}/500</p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => setDecision(null)}
                className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyId !== null}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition disabled:opacity-50 ${
                  decision.status === 'Approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {busyId !== null && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {decision.status === 'Approved' ? 'Setujui Izin' : 'Tolak Izin'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal preview lampiran privat */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-preview-title"
          onClick={closePreview}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <h3
                  id="leave-preview-title"
                  className="truncate text-sm font-bold text-brand-900"
                >
                  {preview.item.attachment_name || 'Lampiran Bukti Izin'}
                </h3>
                <p className="truncate text-xs text-slate-500">
                  {preview.item.employee?.name} · {preview.item.leave_type} ·{' '}
                  {formatRange(preview.item.start_date, preview.item.end_date)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(preview.item)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-accent-600 px-2.5 text-xs font-semibold text-white transition hover:bg-accent-700"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Unduh
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Tutup preview"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {isPreviewPdf ? (
                <iframe
                  src={preview.url}
                  title={preview.item.attachment_name || 'Preview PDF'}
                  className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={preview.url}
                  alt={preview.item.attachment_name || 'Bukti izin'}
                  className="mx-auto max-h-[70vh] rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
