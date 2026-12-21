import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, History, Loader2, Pencil, X } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { attendanceApi, USE_MOCK } from '../../services/api';

const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);

const toHHmm = (val) => (val ? String(val).trim().slice(0, 5) : '');

const getLocalToday = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateTime = (isoString) => {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function EditAttendanceModal({ target, onClose, onSaved, onShowToast }) {
  const isCreateMode = target?.mode === 'create' || !target?.record;
  const record = target?.record || null;
  const employee = target?.employee || null;

  const parsedId = Number(record?.id);
  const hasExistingId = !isCreateMode && Number.isInteger(parsedId) && parsedId > 0;

  const [date, setDate] = useState('');
  const [actualIn, setActualIn] = useState('');
  const [actualOut, setActualOut] = useState('');
  const [reason, setReason] = useState('');
  const [confirmOverrideLeave, setConfirmOverrideLeave] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const shiftName = record?.shiftName || employee?.shiftName || '-';
  const shiftIn = toHHmm(record?.shiftIn || employee?.shiftIn);
  const shiftOut = toHHmm(record?.shiftOut || employee?.shiftOut);
  const isOvernight = Boolean(shiftIn && shiftOut && shiftOut <= shiftIn);
  const isLeave = Boolean(record && LEAVE_STATUSES.has(record.remark));
  const hasApprovedOvertime = Number(record?.overtimeMinutes || 0) > 0;

  const shouldLoadHistory = useMemo(
    () => Boolean(target && hasExistingId && (record?.isEdited || Number(record?.editCount || 0) > 0)),
    [target, hasExistingId, record?.isEdited, record?.editCount]
  );

  useEffect(() => {
    if (!target) return;
    setDate(isCreateMode ? getLocalToday() : record?.date || '');
    setActualIn(isCreateMode ? '' : toHHmm(record?.actualIn));
    setActualOut(isCreateMode ? '' : toHHmm(record?.actualOut));
    setReason('');
    setConfirmOverrideLeave(false);
    setFormError('');
    setHistory([]);
    setHistoryError('');
  }, [target, isCreateMode, record]);

  useEffect(() => {
    if (!target || !shouldLoadHistory || USE_MOCK) return;
    let active = true;
    setHistoryLoading(true);
    setHistoryError('');

    attendanceApi
      .fetchAdjustments(parsedId)
      .then((res) => {
        if (!active) return;
        setHistory(Array.isArray(res?.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        setHistoryError(err.message || 'Gagal memuat riwayat koreksi.');
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target, shouldLoadHistory, parsedId]);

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

  if (!target || !employee) return null;

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (USE_MOCK) {
      setFormError('Fitur koreksi jam presensi hanya tersedia pada mode API (VITE_USE_MOCK=false).');
      return;
    }

    const normIn = toHHmm(actualIn);
    const normOut = toHHmm(actualOut);
    const origIn = isCreateMode ? '' : toHHmm(record?.actualIn);
    const origOut = isCreateMode ? '' : toHHmm(record?.actualOut);
    const trimmedReason = reason.trim();

    if (isCreateMode && !date) {
      setFormError('Tanggal presensi wajib dipilih.');
      return;
    }

    if (isCreateMode && !normIn && !normOut) {
      setFormError('Isi minimal salah satu jam Clock In atau Clock Out untuk input manual.');
      return;
    }

    if (!isCreateMode && !isLeave && normIn === origIn && normOut === origOut) {
      setFormError('Tidak ada perubahan jam presensi dari data sebelumnya.');
      return;
    }

    if (normIn && normOut && !isOvernight && normOut < normIn) {
      setFormError('Jam Clock Out tidak boleh lebih awal dari jam Clock In.');
      return;
    }

    if (isLeave && !confirmOverrideLeave) {
      setFormError(
        `Centang konfirmasi terlebih dahulu sebelum mengubah status ${record.remark} menjadi koreksi kehadiran.`
      );
      return;
    }

    if (!trimmedReason) {
      setFormError('Alasan koreksi wajib diisi untuk jejak audit HR.');
      return;
    }

    setSubmitting(true);
    setFormError('');

    try {
      const res = hasExistingId
        ? await attendanceApi.updateAttendance(parsedId, {
            actualIn: normIn || null,
            actualOut: normOut || null,
            reason: trimmedReason,
            confirmOverrideLeave,
          })
        : await attendanceApi.adjustAttendance({
            employeeId: employee.id,
            date,
            actualIn: normIn || null,
            actualOut: normOut || null,
            reason: trimmedReason,
            confirmOverrideLeave,
          });

      if (onSaved) {
        await onSaved(res?.data, res?.message);
      }
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan koreksi jam presensi.');
      if (onShowToast) onShowToast(err.message || 'Gagal menyimpan koreksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const employeeName = employee.name || record?.employeeName || '-';
  const employeeNo = employee.employeeNo || record?.employeeNo || '-';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adj-modal-title"
      onClick={handleClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="custom-scrollbar max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="adj-modal-title" className="flex items-center gap-2 text-base font-bold text-brand-900">
              <Pencil className="h-4 w-4 text-accent-600" aria-hidden="true" />
              {isCreateMode ? 'Input Koreksi Presensi Manual' : 'Koreksi Jam Presensi'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {employeeName} ({employeeNo})
              {!isCreateMode && record?.date ? ` · ${record.date}` : ''}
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

        {/* Info Terkunci */}
        <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 ring-1 ring-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-semibold text-slate-700">Shift:</span> {shiftName}{' '}
              {shiftIn && shiftOut ? `(${shiftIn}–${shiftOut})` : ''}
              {isOvernight ? ' · Lintas hari' : ''}
            </span>
            {!isCreateMode && record?.remark && <StatusBadge status={record.remark} />}
          </div>

          {!isCreateMode && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600">
              <span>
                In sebelumnya:{' '}
                <strong className="text-slate-800">{toHHmm(record?.actualIn) || '-'}</strong>
              </span>
              <span>
                Out sebelumnya:{' '}
                <strong className="text-slate-800">{toHHmm(record?.actualOut) || '-'}</strong>
              </span>
            </div>
          )}

          {hasApprovedOvertime && (
            <p className="mt-1.5 text-[11px] font-medium text-accent-700">
              Lembur Approved ({Number(record.overtimeHours || 0).toFixed(2)} jam) tetap terjaga dan
              dihitung ulang otomatis.
            </p>
          )}
        </div>

        {/* Input Tanggal (khusus mode Input Manual / Create) */}
        {isCreateMode && (
          <div className="mt-4">
            <label htmlFor="adj-date" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tanggal Presensi <span className="text-red-600">*</span>
            </label>
            <input
              id="adj-date"
              type="date"
              required
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (formError) setFormError('');
              }}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
            />
          </div>
        )}

        {/* Peringatan Override Izin / Sakit / Cuti */}
        {isLeave && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  Tanggal ini sedang berstatus {record.remark}.
                </p>
                <p className="mt-0.5 text-amber-800">
                  Menyimpan jam presensi akan menimpa status {record.remark} menjadi status kehadiran
                  sesuai hasil hitung ulang.
                </p>
                <label className="mt-2 flex cursor-pointer items-center gap-2 font-medium text-amber-950">
                  <input
                    type="checkbox"
                    checked={confirmOverrideLeave}
                    onChange={(e) => {
                      setConfirmOverrideLeave(e.target.checked);
                      if (formError) setFormError('');
                    }}
                    className="h-4 w-4 rounded border-amber-400 text-accent-600 focus:ring-accent-600"
                  />
                  <span>Saya mengonfirmasi perubahan status {record.remark} ini.</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Input Jam Clock In & Clock Out */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="adj-actual-in" className="text-sm font-medium text-slate-700">
                Clock In
              </label>
              {actualIn && (
                <button
                  type="button"
                  onClick={() => {
                    setActualIn('');
                    if (formError) setFormError('');
                  }}
                  className="text-[11px] font-medium text-slate-500 transition hover:text-red-600"
                >
                  Kosongkan
                </button>
              )}
            </div>
            <input
              id="adj-actual-in"
              type="time"
              value={actualIn}
              onChange={(e) => {
                setActualIn(e.target.value);
                if (formError) setFormError('');
              }}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="adj-actual-out" className="text-sm font-medium text-slate-700">
                Clock Out
              </label>
              {actualOut && (
                <button
                  type="button"
                  onClick={() => {
                    setActualOut('');
                    if (formError) setFormError('');
                  }}
                  className="text-[11px] font-medium text-slate-500 transition hover:text-red-600"
                >
                  Kosongkan
                </button>
              )}
            </div>
            <input
              id="adj-actual-out"
              type="time"
              value={actualOut}
              onChange={(e) => {
                setActualOut(e.target.value);
                if (formError) setFormError('');
              }}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
            />
          </div>
        </div>

        <p className="mt-1.5 text-xs text-slate-500">
          {!isCreateMode && !actualIn && !actualOut
            ? 'Kedua jam dikosongkan — status akan dihitung ulang menjadi Absent.'
            : 'Status (Late, Early Out, No Clock In/Out) & menit kerja dihitung otomatis di server.'}
        </p>

        {/* Alasan Koreksi */}
        <div className="mt-4">
          <label htmlFor="adj-reason" className="mb-1.5 block text-sm font-medium text-slate-700">
            Alasan Koreksi <span className="text-red-600">*</span>
          </label>
          <textarea
            id="adj-reason"
            rows={3}
            required
            autoFocus={!isCreateMode}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Contoh: Lupa clock out, dikonfirmasi leader produksi / kendala GPS di basecamp Driver."
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Wajib diisi dan tersimpan permanen di log audit HR.
            </p>
            <p className="text-xs text-slate-400">{reason.length}/500</p>
          </div>
        </div>

        {/* Riwayat Audit Sebelumnya */}
        {shouldLoadHistory && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
              <History className="h-3.5 w-3.5 text-accent-600" aria-hidden="true" />
              Riwayat Koreksi ({record?.editCount || history.length}x)
            </h4>

            {historyLoading && (
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Memuat riwayat koreksi...
              </p>
            )}

            {historyError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {historyError}
              </p>
            )}

            {!historyLoading && !historyError && history.length > 0 && (
              <ul className="custom-scrollbar max-h-40 space-y-2 overflow-y-auto pr-1">
                {history.map((log) => (
                  <li
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {log.editorName || 'HR Administrator'}
                      </span>
                      <span>{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-700">
                      In: {log.oldActualIn || '-'} &rarr; <strong>{log.newActualIn || '-'}</strong>
                      {' · '}
                      Out: {log.oldActualOut || '-'} &rarr; <strong>{log.newActualOut || '-'}</strong>
                      {log.oldRemark !== log.newRemark && (
                        <>
                          {' · '}
                          <span className="font-sans">
                            {log.oldRemark || '-'} &rarr; <strong>{log.newRemark || '-'}</strong>
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-slate-600">
                      {log.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {formError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {formError}
          </p>
        )}

        {/* Footer */}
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
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white transition hover:bg-accent-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {isCreateMode ? 'Simpan Koreksi' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  );
}