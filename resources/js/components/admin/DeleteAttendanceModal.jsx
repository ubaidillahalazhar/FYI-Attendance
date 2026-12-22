import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { attendanceApi, USE_MOCK } from '../../services/api';

const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);

export default function DeleteAttendanceModal({ target, onClose, onDeleted, onShowToast }) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!target) return;
    setReason('');
    setFormError('');
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, submitting, onClose]);

  if (!target) return null;

  const isLeave = LEAVE_STATUSES.has(target.remark);
  const hasApprovedOvertime = Number(target.overtimeMinutes || 0) > 0;

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (USE_MOCK) {
      setFormError('Fitur hapus presensi hanya tersedia pada mode API (VITE_USE_MOCK=false).');
      return;
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setFormError('Alasan penghapusan wajib diisi untuk log audit HR.');
      return;
    }

    setSubmitting(true);
    setFormError('');

    try {
      const res = await attendanceApi.deleteAttendance(target.id, {
        reason: trimmedReason,
      });

      if (onDeleted) {
        await onDeleted(target, res?.message);
      }
    } catch (err) {
      setFormError(err.message || 'Gagal menghapus data presensi.');
      if (onShowToast) onShowToast(err.message || 'Gagal menghapus presensi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="del-att-title"
      onClick={handleClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="del-att-title" className="flex items-center gap-2 text-base font-bold text-red-700">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Hapus Data Presensi
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {target.employeeName} ({target.employeeNo}) &middot; {target.date}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Tutup"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Ringkasan record yang akan dihapus */}
        <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 ring-1 ring-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-semibold text-slate-700">Shift:</span> {target.shiftName}{' '}
              ({target.shiftIn}&ndash;{target.shiftOut})
            </span>
            {target.remark && <StatusBadge status={target.remark} />}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-700">
            <span>In: <strong>{target.actualIn || '-'}</strong></span>
            <span>Out: <strong>{target.actualOut || '-'}</strong></span>
            {Number(target.editCount || 0) > 0 && (
              <span className="font-sans font-medium text-accent-700">
                Pernah dikoreksi HR ({target.editCount}x)
              </span>
            )}
          </div>
        </div>

        {/* Peringatan dampak ke modul Izin / Lembur */}
        {(isLeave || hasApprovedOvertime) && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="space-y-1">
                {isLeave && (
                  <p>
                    Status <strong>{target.remark}</strong> berasal dari pengajuan izin. Menghapus baris
                    presensi ini <strong>tidak membatalkan</strong> data di menu Leave Approvals.
                  </p>
                )}
                {hasApprovedOvertime && (
                  <p>
                    Terdapat lembur Approved (
                    <strong>{Number(target.overtimeHours || 0).toFixed(2)} jam</strong>). Data di menu
                    Overtime Approvals tetap tersimpan dan akan tersinkron ulang bila presensi tanggal
                    ini diisi kembali.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Alasan penghapusan wajib */}
        <div className="mt-4">
          <label htmlFor="del-att-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
            Alasan Penghapusan <span className="text-red-600">*</span>
          </label>
          <textarea
            id="del-att-reason"
            rows={3}
            required
            autoFocus
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Contoh: Salah jadwal uji coba / peserta salah akun saat clock in."
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/20"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Data disembunyikan dari laporan (soft delete) &amp; alasan disimpan di audit log.
            </p>
            <p className="text-xs text-slate-400">{reason.length}/500</p>
          </div>
        </div>

        {formError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {formError}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            )}
            Hapus Presensi
          </button>
        </div>
      </form>
    </div>
  );
}