import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarOff, Loader2, Paperclip, Upload, X } from 'lucide-react';
import { formatDateISO } from '../../utils/timeUtils';

const LEAVE_TYPES = [
  { value: 'Izin', label: 'Izin', desc: 'Keperluan pribadi/mendesak' },
  { value: 'Sakit', label: 'Sakit', desc: 'Kendala kesehatan' },
  { value: 'Cuti', label: 'Cuti', desc: 'Cuti tahunan/resmi' },
];

const MAX_FILE_BYTES = 500 * 1024; // 500 KB (selaras dengan max:500 di Laravel)
const MAX_RAW_IMAGE_BYTES = 20 * 1024 * 1024; // Batas aman decoding di browser HP (20 MB)
const MAX_DIMENSION_STEPS = [1920, 1440, 1280, 1024, 800, 640];
const QUALITY_STEPS = [0.82, 0.70, 0.58, 0.46];

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png']);
const PDF_MIMES = new Set(['application/pdf']);
const IMAGE_EXT_RE = /\.(jpe?g|png)$/i;
const PDF_EXT_RE = /\.pdf$/i;

const formatFileSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

function toJpegFileName(originalName = 'lampiran') {
  const base = originalName.replace(/\.[^/.]+$/, '').trim();
  return `${base || 'lampiran'}.jpg`;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibaca atau rusak.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser gagal memproses kompresi gambar.'));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

async function compressImageToLimit(file, maxBytes) {
  const img = await loadImage(file);
  const origWidth = img.naturalWidth || img.width;
  const origHeight = img.naturalHeight || img.height;

  if (!origWidth || !origHeight) {
    throw new Error('Dimensi gambar tidak valid.');
  }

  const longestSide = Math.max(origWidth, origHeight);
  const dimensionSteps = [
    ...new Set([
      Math.min(longestSide, MAX_DIMENSION_STEPS[0]),
      ...MAX_DIMENSION_STEPS.filter((d) => d < longestSide),
    ]),
  ].sort((a, b) => b - a);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung kompresi gambar otomatis.');
  }

  try {
    for (const maxDim of dimensionSteps) {
      const scale = Math.min(1, maxDim / longestSide);
      const targetWidth = Math.max(1, Math.round(origWidth * scale));
      const targetHeight = Math.max(1, Math.round(origHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      // Isi background putih agar PNG transparan tidak berubah hitam saat dikonversi ke JPEG.
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        if (blob.size <= maxBytes) {
          return new File([blob], toJpegFileName(file.name), {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
        }
      }
    }
  } finally {
    // Lepas memori canvas secepat mungkin, terutama di Safari iOS.
    canvas.width = 0;
    canvas.height = 0;
  }

  throw new Error(
    'Gambar tidak dapat diperkecil di bawah 500 KB. Coba potong bagian yang tidak perlu atau pilih file lain.'
  );
}

function countWorkdays(startStr, endStr) {
  if (!startStr || !endStr || endStr < startStr) return { workdays: 0, calendarDays: 0 };
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  let workdays = 0;
  let calendarDays = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    calendarDays += 1;
    const day = d.getDay();
    if (day !== 0 && day !== 6) workdays += 1;
  }
  return { workdays, calendarDays };
}

export default function LeaveRequestModal({ isOpen, onClose, onSubmit }) {
  const today = formatDateISO(new Date());
  const [leaveType, setLeaveType] = useState('Izin');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [compressionInfo, setCompressionInfo] = useState(null);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);
  const compressionSeqRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy && !compressing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, compressing, onClose]);

  const { workdays, calendarDays } = useMemo(
    () => countWorkdays(startDate, endDate),
    [startDate, endDate]
  );

  if (!isOpen) return null;

  const resetForm = () => {
    compressionSeqRef.current += 1;
    const freshToday = formatDateISO(new Date());
    setLeaveType('Izin');
    setStartDate(freshToday);
    setEndDate(freshToday);
    setReason('');
    setAttachment(null);
    setCompressionInfo(null);
    setCompressing(false);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStartDateChange = (val) => {
    setStartDate(val);
    if (!endDate || val > endDate) {
      setEndDate(val);
    }
    setError('');
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isPdf =
      PDF_MIMES.has(file.type) ||
      (!file.type && PDF_EXT_RE.test(file.name)) ||
      (PDF_EXT_RE.test(file.name) && !IMAGE_MIMES.has(file.type));
    const isImage = IMAGE_MIMES.has(file.type) || (!isPdf && IMAGE_EXT_RE.test(file.name));

    if (!isImage && !isPdf) {
      setError('File bukti harus berformat JPG, PNG, atau PDF.');
      return;
    }

    if (isPdf) {
      if (file.size > MAX_FILE_BYTES) {
        setError('Ukuran file PDF maksimal 500 KB. Silakan kompres PDF terlebih dahulu.');
        return;
      }
      compressionSeqRef.current += 1;
      setCompressing(false);
      setError('');
      setAttachment(file);
      setCompressionInfo(null);
      return;
    }

    // Gambar yang sudah <= 500 KB dipakai langsung tanpa kompresi.
    if (file.size <= MAX_FILE_BYTES) {
      compressionSeqRef.current += 1;
      setCompressing(false);
      setError('');
      setAttachment(file);
      setCompressionInfo(null);
      return;
    }

    if (file.size > MAX_RAW_IMAGE_BYTES) {
      setError('Ukuran gambar asli terlalu besar (maksimal 20 MB sebelum kompresi).');
      return;
    }

    const seq = compressionSeqRef.current + 1;
    compressionSeqRef.current = seq;
    setError('');
    setCompressing(true);

    try {
      const compressedFile = await compressImageToLimit(file, MAX_FILE_BYTES);
      if (compressionSeqRef.current !== seq) return;
      setAttachment(compressedFile);
      setCompressionInfo({
        originalSize: file.size,
        compressedSize: compressedFile.size,
      });
    } catch (err) {
      if (compressionSeqRef.current !== seq) return;
      setAttachment(null);
      setCompressionInfo(null);
      setError(
        err?.message ||
          'Gagal mengompres gambar di bawah 500 KB. Coba foto ulang atau pilih file yang lebih kecil.'
      );
    } finally {
      if (compressionSeqRef.current === seq) {
        setCompressing(false);
      }
    }
  };

  const clearFile = () => {
    compressionSeqRef.current += 1;
    setCompressing(false);
    setAttachment(null);
    setCompressionInfo(null);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (compressing) return;
    setError('');

    if (!startDate || !endDate) {
      setError('Tanggal mulai dan selesai wajib diisi.');
      return;
    }
    if (endDate < startDate) {
      setError('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      return;
    }
    if (calendarDays > 61) {
      setError('Rentang pengajuan izin maksimal 60 hari kalender per pengajuan.');
      return;
    }
    if (workdays === 0) {
      setError('Rentang tanggal harus mencakup minimal 1 hari kerja (Senin–Jumat).');
      return;
    }
    if (!reason.trim()) {
      setError('Alasan izin wajib diisi.');
      return;
    }

    setBusy(true);
    try {
      const res = await onSubmit?.({
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
        attachment,
      });
      if (res?.ok) {
        resetForm();
        onClose();
      } else if (res?.error) {
        setError(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-modal-title"
      onClick={() => !busy && !compressing && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <CalendarOff className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 id="leave-modal-title" className="text-base font-bold text-brand-900">
                Ajukan Izin
              </h3>
              <p className="text-xs text-slate-500">Izin, Sakit, atau Cuti</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy || compressing}
            onClick={onClose}
            aria-label="Tutup form izin"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4">
          {/* Jenis izin */}
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-700">Jenis Pengajuan</legend>
            <div className="grid grid-cols-3 gap-2">
              {LEAVE_TYPES.map((lt) => {
                const active = leaveType === lt.value;
                return (
                  <button
                    key={lt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLeaveType(lt.value)}
                    className={`rounded-xl border px-3 py-2.5 text-center transition ${
                      active
                        ? 'border-accent-600 bg-accent-50 text-accent-800 ring-1 ring-accent-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-sm font-bold">{lt.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">
                      {lt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Tanggal */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="leave-start"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Tanggal Mulai
              </label>
              <input
                id="leave-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
              />
            </div>
            <div>
              <label
                htmlFor="leave-end"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Tanggal Selesai
              </label>
              <input
                id="leave-end"
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setError('');
                }}
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
              />
            </div>
          </div>

          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200/80">
            Durasi terhitung:{' '}
            <span className="font-semibold text-brand-900">{workdays} hari kerja</span>
            {calendarDays > workdays && (
              <span className="text-slate-500"> (Sabtu–Minggu otomatis dilewati)</span>
            )}
          </p>

          {/* Alasan */}
          <div className="mt-4">
            <label
              htmlFor="leave-reason"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Alasan
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              required
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Jelaskan alasan pengajuan izin Anda..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20"
            />
            <p className="mt-1 text-right text-xs text-slate-400">{reason.length}/1000</p>
          </div>

          {/* Lampiran bukti */}
          <div className="mt-3">
            <label
              htmlFor="leave-attachment"
              className="mb-1 block text-sm font-semibold text-slate-700"
            >
              Lampiran Bukti{' '}
              <span className="text-xs font-normal text-slate-500">
                (opsional · JPG/PNG/PDF, maks 500 KB)
              </span>
            </label>
            <p className="mb-2 text-[11px] text-slate-500">
              Foto JPG/PNG di atas 500 KB akan dikompres otomatis sebelum dikirim.
            </p>
            {leaveType === 'Sakit' && (
              <p className="mb-2 text-xs text-purple-700">
                Disarankan melampirkan surat keterangan dokter jika tersedia.
              </p>
            )}

            <input
              ref={fileInputRef}
              id="leave-attachment"
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            {compressing ? (
              <div
                aria-live="polite"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-accent-300 bg-accent-50/60 px-4 py-3 text-sm font-medium text-accent-700"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Mengompres gambar agar ≤ 500 KB…
              </div>
            ) : !attachment ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600 transition hover:border-accent-400 hover:bg-accent-50/50 hover:text-accent-700"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Pilih file bukti
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Paperclip className="h-4 w-4 shrink-0 text-accent-700" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-brand-900">
                      {attachment.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {compressionInfo ? (
                        <>
                          <span className="font-medium text-emerald-700">
                            {formatFileSize(compressionInfo.compressedSize)}
                          </span>{' '}
                          (dikompres otomatis dari {formatFileSize(compressionInfo.originalSize)})
                        </>
                      ) : (
                        formatFileSize(attachment.size)
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearFile}
                  aria-label="Hapus lampiran"
                  className="rounded-lg p-1 text-slate-500 transition hover:bg-white hover:text-red-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <div className="mt-5 flex gap-2.5 pb-1">
            <button
              type="button"
              disabled={busy || compressing}
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || compressing}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent-600 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-700 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? 'Mengirim…' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}