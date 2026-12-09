import React, { useState } from 'react';
import { X, Send, Loader2, Timer } from 'lucide-react';
import Sheet from '../common/Sheet';
import { calculateOvertimeDuration, formatDateISO } from '../../utils/timeUtils';

const input =
  'block w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 transition-colors duration-200 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20';

function OvertimeForm({ onClose, onSubmit, defaultStart }) {
  const [overtimeDate, setOvertimeDate] = useState(formatDateISO(new Date()));
  const [startTime, setStartTime] = useState(defaultStart || '17:00');
  const [endTime, setEndTime] = useState('19:00');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { minutes, hours } = calculateOvertimeDuration(startTime, endTime);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (minutes <= 0) return setError('Jam selesai harus setelah jam mulai.');
    if (!reason.trim()) return setError('Tuliskan alasan lembur.');
    setSubmitting(true);
    try {
      await onSubmit({ overtimeDate, startTime, endTime, reason: reason.trim(), overtimeMinutes: minutes, overtimeHours: hours });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-h-[88vh] flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 id="ot-title" className="text-lg font-bold text-brand-900">Ajukan Lembur</h2>
          <p className="text-sm text-slate-600">Dikirim ke HR untuk disetujui.</p>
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

      <div className="space-y-4 overflow-y-auto px-5 py-4">
        <div>
          <label htmlFor="ot-date" className="mb-1.5 block text-sm font-semibold text-slate-700">Tanggal</label>
          <input id="ot-date" type="date" value={overtimeDate} onChange={(e) => setOvertimeDate(e.target.value)} className={input} required />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ot-start" className="mb-1.5 block text-sm font-semibold text-slate-700">Mulai</label>
            <input id="ot-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={input} required />
          </div>
          <div>
            <label htmlFor="ot-end" className="mb-1.5 block text-sm font-semibold text-slate-700">Selesai</label>
            <input
              id="ot-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-invalid={minutes <= 0}
              aria-describedby="ot-duration"
              className={`${input} ${minutes <= 0 ? 'border-red-400' : ''}`}
              required
            />
          </div>
        </div>

        <p
          id="ot-duration"
          aria-live="polite"
          className={`flex items-center gap-2 rounded-xl px-3.5 py-3 text-sm ring-1 ${
            minutes > 0 ? 'bg-accent-50 text-accent-800 ring-accent-200' : 'bg-red-50 text-red-700 ring-red-200'
          }`}
        >
          <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
          {minutes > 0 ? (
            <>Durasi <strong className="ml-auto">{hours} jam ({minutes} menit)</strong></>
          ) : (
            'Jam selesai harus setelah jam mulai.'
          )}
        </p>

        <div>
          <label htmlFor="ot-reason" className="mb-1.5 block text-sm font-semibold text-slate-700">Alasan</label>
          <textarea
            id="ot-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: menyelesaikan target produksi line 2"
            className={`${input} py-2.5 placeholder:text-slate-400`}
            required
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </p>
        )}
      </div>

      <footer className="grid grid-cols-2 gap-3 border-t border-slate-200 px-5 py-4">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 transition-colors duration-200 hover:bg-slate-50"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent-600 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-accent-700 disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
          {submitting ? 'Mengirim…' : 'Kirim Pengajuan'}
        </button>
      </footer>
    </form>
  );
}

export default function OvertimeRequestModal({ isOpen, onClose, onSubmit, defaultStart }) {
  // Form mounts fresh on every open, so state resets without manual clearing.
  return (
    <Sheet open={isOpen} onClose={onClose} labelledBy="ot-title">
      <OvertimeForm onClose={onClose} onSubmit={onSubmit} defaultStart={defaultStart} />
    </Sheet>
  );
}
