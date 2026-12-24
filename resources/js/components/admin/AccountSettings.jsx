import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  UserPlus,
  Search,
  Eye,
  EyeOff,
  Copy,
  Check,
  Pencil,
  Trash2,
  X,
  KeyRound,
  ShieldCheck,
  Hash,
  ChevronDown,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import PageHeader from '../common/PageHeader';
import { accountApi, shiftApi, USE_MOCK } from '../../services/api';

const EMPLOYMENT_TYPES = ['Magang', 'Outsourcing', 'Driver'];
const REQUIRED_SHIFT_COUNT = 2;

const DEPARTMENTS = [
  'Sales',
  'Engineering',
  'QC/QA',
  'Purchasing',
  'PPIC',
  'Production',
  'HRGA',
  'MR',
];

const MOCK_SHIFTS = {
  normal: [
    { id: 101, code: 'OFFICE', name: 'OFFICE', shiftIn: '07:30', shiftOut: '16:35', isRamadhan: false },
    { id: 102, code: 'OFFICE_JUMAT', name: 'OFFICE JUMAT', shiftIn: '07:30', shiftOut: '16:55', isRamadhan: false },
    { id: 103, code: 'SHIFT_PAGI', name: 'SHIFT PAGI', shiftIn: '06:30', shiftOut: '15:25', isRamadhan: false },
    { id: 104, code: 'SHIFT_JUMAT', name: 'SHIFT JUMAT', shiftIn: '06:30', shiftOut: '15:40', isRamadhan: false },
  ],
  ramadhan: [
    { id: 201, code: 'SHIFT012', name: 'OFFICE RM', shiftIn: '07:00', shiftOut: '15:45', isRamadhan: true },
    { id: 202, code: 'SHIFT013', name: 'OFFICE JUMAT RM', shiftIn: '07:00', shiftOut: '16:00', isRamadhan: true },
    { id: 203, code: 'SHIFT010', name: 'SHIFT PAGI RM', shiftIn: '06:00', shiftOut: '14:55', isRamadhan: true },
    { id: 204, code: 'SHIFT011', name: 'SHIFT JUMAT RM', shiftIn: '06:00', shiftOut: '15:10', isRamadhan: true },
  ],
};

const MOCK_ACCOUNTS = [
  {
    id: 1,
    employeeId: null,
    employeeNo: null,
    employeeName: 'Admin HR',
    email: 'admin.hr@yahata.co.id',
    password: 'AdminYahata#2026',
    role: 'hr',
    employmentType: null,
    department: 'HRGA',
    shiftId: 101,
    shiftName: 'OFFICE',
    shiftCode: 'OFFICE',
    shiftIn: '07:30',
    shiftOut: '16:35',
    normalShiftIds: [101, 102],
    normalShifts: [MOCK_SHIFTS.normal[0], MOCK_SHIFTS.normal[1]],
    ramadhanShiftId: 201,
    ramadhanShiftName: 'OFFICE RM',
    ramadhanShiftCode: 'SHIFT012',
    ramadhanShiftIn: '07:00',
    ramadhanShiftOut: '15:45',
    ramadhanShiftIds: [201, 202],
    ramadhanShifts: [MOCK_SHIFTS.ramadhan[0], MOCK_SHIFTS.ramadhan[1]],
  },
  {
    id: 2,
    employeeId: 1,
    employeeNo: 'EMP-2024-001',
    employeeName: 'Budi Santoso',
    email: 'budi.santoso@yahata.co.id',
    password: 'BudiPKL#001',
    role: 'peserta',
    employmentType: 'Magang',
    department: 'Engineering',
    shiftId: 101,
    shiftName: 'OFFICE',
    shiftCode: 'OFFICE',
    shiftIn: '07:30',
    shiftOut: '16:35',
    normalShiftIds: [101, 102],
    normalShifts: [MOCK_SHIFTS.normal[0], MOCK_SHIFTS.normal[1]],
    ramadhanShiftId: 201,
    ramadhanShiftName: 'OFFICE RM',
    ramadhanShiftCode: 'SHIFT012',
    ramadhanShiftIn: '07:00',
    ramadhanShiftOut: '15:45',
    ramadhanShiftIds: [201, 202],
    ramadhanShifts: [MOCK_SHIFTS.ramadhan[0], MOCK_SHIFTS.ramadhan[1]],
  },
  {
    id: 3,
    employeeId: 2,
    employeeNo: 'EMP-2024-002',
    employeeName: 'Siti Rahmawati',
    email: 'siti.rahmawati@yahata.co.id',
    password: 'SitiPKL#002',
    role: 'peserta',
    employmentType: 'Outsourcing',
    department: 'Production',
    shiftId: 103,
    shiftName: 'SHIFT PAGI',
    shiftCode: 'SHIFT_PAGI',
    shiftIn: '06:30',
    shiftOut: '15:25',
    normalShiftIds: [103, 104],
    normalShifts: [MOCK_SHIFTS.normal[2], MOCK_SHIFTS.normal[3]],
    ramadhanShiftId: 203,
    ramadhanShiftName: 'SHIFT PAGI RM',
    ramadhanShiftCode: 'SHIFT010',
    ramadhanShiftIn: '06:00',
    ramadhanShiftOut: '14:55',
    ramadhanShiftIds: [203, 204],
    ramadhanShifts: [MOCK_SHIFTS.ramadhan[2], MOCK_SHIFTS.ramadhan[3]],
  },
];

const INITIAL_FORM = {
  employeeId: '',
  employeeNo: '',
  employeeName: '',
  email: '',
  password: '',
  role: 'peserta',
  employmentType: 'Magang',
  department: '',
  shiftIds: [],
  ramadhanShiftIds: [],
};

const ROLE_LABELS = {
  hr: 'HR Administrator',
  peserta: 'Peserta',
};

const inputCls =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-800 transition-colors duration-200 hover:border-slate-400 focus:border-accent-600 focus:outline-none focus:ring-2 focus:ring-accent-600/20';

function computeNextEmployeeNo(employees = [], accounts = []) {
  const year = new Date().getFullYear();
  let maxNum = 0;

  const codes = [
    ...employees.map((e) => e.employeeNo),
    ...accounts.map((a) => a.employeeNo),
  ].filter(Boolean);

  for (const code of codes) {
    const match = String(code).match(/^EMP-\d{4}-(\d+)$/);
    if (match) {
      const parsed = Number(match[1]);
      if (parsed > maxNum) maxNum = parsed;
    }
  }

  return `EMP-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

function getRawShiftIds(entity, category) {
  if (!entity) return [];
  const arrayKey = category === 'normal' ? 'normalShiftIds' : 'ramadhanShiftIds';
  const objKey = category === 'normal' ? 'normalShifts' : 'ramadhanShifts';
  const singleKey = category === 'normal' ? 'shiftId' : 'ramadhanShiftId';

  if (Array.isArray(entity[arrayKey]) && entity[arrayKey].length > 0) {
    return [...new Set(entity[arrayKey].map(String))];
  }
  if (Array.isArray(entity[objKey]) && entity[objKey].length > 0) {
    return [...new Set(entity[objKey].map((s) => String(s.id)))];
  }
  if (entity[singleKey]) {
    return [String(entity[singleKey])];
  }
  return [];
}

function getAccountShiftList(account, category) {
  const objKey = category === 'normal' ? 'normalShifts' : 'ramadhanShifts';
  if (Array.isArray(account[objKey]) && account[objKey].length > 0) {
    return account[objKey];
  }
  const nameKey = category === 'normal' ? 'shiftName' : 'ramadhanShiftName';
  if (account[nameKey]) {
    return [
      {
        id: category === 'normal' ? account.shiftId : account.ramadhanShiftId,
        name: account[nameKey],
        code: category === 'normal' ? account.shiftCode : account.ramadhanShiftCode,
        shiftIn: category === 'normal' ? account.shiftIn : account.ramadhanShiftIn,
        shiftOut: category === 'normal' ? account.shiftOut : account.ramadhanShiftOut,
      },
    ];
  }
  return [];
}

function orderSelectedShifts(shiftObjects = []) {
  return [...shiftObjects].sort((a, b) => {
    const isJumatA = `${a.code || ''} ${a.name || ''}`.toUpperCase().includes('JUMAT');
    const isJumatB = `${b.code || ''} ${b.name || ''}`.toUpperCase().includes('JUMAT');
    if (isJumatA !== isJumatB) return isJumatA ? 1 : -1;
    return 0;
  });
}

function getShiftFilterKey(shift) {
  if (!shift) return '';
  if (shift.id !== null && shift.id !== undefined && shift.id !== '') {
    return `id:${shift.id}`;
  }
  return `name:${String(shift.name || '').trim().toLowerCase()}`;
}

function formatShiftFilterLabel(shift) {
  const time = shift.shiftIn && shift.shiftOut ? ` (${shift.shiftIn}–${shift.shiftOut})` : '';
  return `${shift.name || 'Shift'}${time}`;
}

function ShiftMultiCombobox({
  id,
  label,
  required = false,
  options = [],
  selectedIds = [],
  onChange,
  maxSelect = REQUIRED_SHIFT_COUNT,
  placeholder,
  loading = false,
  loadError = '',
  onRetry,
  helperText = '',
  legacyWarning = null,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);
  const selectedShifts = useMemo(
    () =>
      selectedIds
        .map((selId) => options.find((s) => String(s.id) === String(selId)))
        .filter(Boolean),
    [selectedIds, options]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((shift) =>
      `${shift.name || ''} ${shift.code || ''} ${shift.shiftIn || ''} ${shift.shiftOut || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [options, query]);

  const count = selectedIds.length;
  const isComplete = count === maxSelect;
  const isPartial = count > 0 && count < maxSelect;

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [open]);

  const toggleShift = (rawId) => {
    const idStr = String(rawId);
    if (selectedSet.has(idStr)) {
      onChange(selectedIds.filter((item) => String(item) !== idStr));
      return;
    }
    if (selectedIds.length >= maxSelect) return;

    const next = [...selectedIds.map(String), idStr];
    onChange(next);

    if (next.length >= maxSelect) {
      setOpen(false);
      setQuery('');
    }
  };

  const removeShift = (e, rawId) => {
    e.stopPropagation();
    const idStr = String(rawId);
    onChange(selectedIds.filter((item) => String(item) !== idStr));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
    }
  };

  const badgeTone = isComplete
    ? 'bg-emerald-100 text-emerald-700'
    : isPartial
      ? 'bg-amber-100 text-amber-800'
      : 'bg-slate-100 text-slate-600';

  const triggerBorder = open
    ? 'border-accent-600 ring-2 ring-accent-600/20'
    : isPartial
      ? 'border-amber-400 hover:border-amber-500'
      : isComplete
        ? 'border-emerald-400 hover:border-emerald-500'
        : 'border-slate-300 hover:border-slate-400';

  return (
    <div ref={containerRef} onKeyDown={handleKeyDown}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${badgeTone}`}>
          {count}/{maxSelect} dipilih
        </span>
      </div>

      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm transition-colors duration-200 focus:outline-none ${triggerBorder}`}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {selectedShifts.length === 0 ? (
            <span className="text-slate-400">{placeholder}</span>
          ) : (
            selectedShifts.map((shift) => (
              <span
                key={shift.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent-200 bg-accent-50 px-2.5 py-1 text-xs font-semibold text-accent-800"
              >
                <span>{shift.name}</span>
                <span className="font-mono text-[10px] font-normal text-accent-600">
                  {shift.shiftIn}–{shift.shiftOut}
                </span>
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Hapus ${shift.name}`}
                  onClick={(e) => removeShift(e, shift.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      removeShift(e, shift.id);
                    }
                  }}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full text-accent-600 hover:bg-accent-200/70 hover:text-accent-900"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </span>
              </span>
            ))
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180 text-accent-600' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, kode, atau jam shift..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 focus:border-accent-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              />
            </div>
          </div>

          <ul role="listbox" aria-multiselectable="true" className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500">Memuat daftar shift...</li>
            ) : loadError ? (
              <li className="space-y-2 px-3 py-4 text-center text-xs text-amber-800">
                <p>Gagal memuat shift: {loadError}</p>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Muat Ulang
                  </button>
                )}
              </li>
            ) : filteredOptions.length === 0 ? (
              <li className="space-y-2 px-3 py-4 text-center text-xs text-slate-500">
                <p>
                  {options.length === 0
                    ? 'Belum ada master shift aktif di server.'
                    : 'Tidak ada shift yang cocok dengan pencarian.'}
                </p>
                {options.length === 0 && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Muat Ulang
                  </button>
                )}
              </li>
            ) : (
              filteredOptions.map((shift) => {
                const isSelected = selectedSet.has(String(shift.id));
                const isDisabled = !isSelected && selectedIds.length >= maxSelect;

                return (
                  <li key={shift.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={isDisabled}
                      onClick={() => toggleShift(shift.id)}
                      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-accent-50/70 text-brand-900'
                          : isDisabled
                            ? 'cursor-not-allowed bg-slate-50/60 text-slate-400 opacity-60'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          isSelected
                            ? 'border-accent-600 bg-accent-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-800">{shift.name}</span>
                          {shift.code && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              {shift.code}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {shift.shiftIn}–{shift.shiftOut}
                        </div>
                      </div>

                      {isDisabled && (
                        <span className="shrink-0 text-[10px] font-medium text-slate-400">
                          Maks. {maxSelect}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>
              {isComplete
                ? `Tepat ${maxSelect} shift dipilih.`
                : `Pilih ${maxSelect - count} shift lagi.`}
            </span>
            <div className="flex items-center gap-2">
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="font-semibold text-red-600 hover:text-red-700"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                }}
                className="font-semibold text-accent-700 hover:text-accent-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {isPartial && (
        <p className="mt-1 text-[11px] font-medium text-amber-700">
          Wajib pilih tepat {maxSelect} shift ({maxSelect - count} lagi).
        </p>
      )}
      {legacyWarning && !open && count === 0 && (
        <p className="mt-1 text-[11px] text-amber-700">{legacyWarning}</p>
      )}
      {helperText && !isPartial && !legacyWarning && (
        <p className="mt-1 text-[11px] text-slate-500">{helperText}</p>
      )}
    </div>
  );
}

function ShiftFilterCombobox({
  id,
  label,
  groups = [],
  selectedValues = [],
  onChange,
  placeholder = 'Semua shift',
  loading = false,
  loadError = '',
  onRetry,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const allOptions = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const selectedItems = useMemo(
    () =>
      selectedValues
        .map((val) => allOptions.find((opt) => opt.value === val))
        .filter(Boolean),
    [selectedValues, allOptions]
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups.filter((group) => group.items.length > 0);
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          `${item.name || ''} ${item.code || ''} ${item.shiftIn || ''} ${item.shiftOut || ''} ${item.hint || ''} ${group.label || ''}`
            .toLowerCase()
            .includes(q)
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, query]);

  const totalFilteredOptions = useMemo(
    () => filteredGroups.reduce((acc, group) => acc + group.items.length, 0),
    [filteredGroups]
  );

  const count = selectedValues.length;

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [open]);

  const toggleOption = (val) => {
    if (selectedSet.has(val)) {
      onChange(selectedValues.filter((item) => item !== val));
      return;
    }
    onChange([...selectedValues, val]);
  };

  const removeOption = (e, val) => {
    e.stopPropagation();
    onChange(selectedValues.filter((item) => item !== val));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
    }
  };

  const triggerBorder = open
    ? 'border-accent-600 ring-2 ring-accent-600/20'
    : count > 0
      ? 'border-accent-400 hover:border-accent-500'
      : 'border-slate-300 hover:border-slate-400';

  return (
    <div ref={containerRef} onKeyDown={handleKeyDown} className="relative">
      <div className="mb-1 flex h-4 items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11px] font-semibold uppercase tracking-wide text-slate-500"
        >
          {label}
        </label>
        {count > 0 && (
          <span className="rounded-md bg-accent-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-accent-800">
            {count} dipilih
          </span>
        )}
      </div>

      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-1.5 text-left text-sm transition-colors duration-200 focus:outline-none ${triggerBorder}`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {selectedItems.length === 0 ? (
            <span className="truncate text-slate-800">{placeholder}</span>
          ) : (
            selectedItems.map((item) => (
              <span
                key={item.value}
                title={item.label}
                className="inline-flex max-w-full items-center gap-1 rounded-lg border border-accent-200 bg-accent-50 px-2 py-0.5 text-xs font-semibold text-accent-800"
              >
                <span className="truncate">{item.name}</span>
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={`Hapus filter ${item.name}`}
                  onClick={(e) => removeOption(e, item.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      removeOption(e, item.value);
                    }
                  }}
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-accent-600 hover:bg-accent-200/70 hover:text-accent-900"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </span>
              </span>
            ))
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180 text-accent-600' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-full min-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-[320px]">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, kode, atau jam shift..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 focus:border-accent-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              />
            </div>
          </div>

          {!loading && loadError && (
            <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              <span className="min-w-0 truncate">Gagal memuat shift: {loadError}</span>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Muat Ulang
                </button>
              )}
            </div>
          )}

          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto">
            {loading ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500">
                Memuat daftar shift...
              </li>
            ) : totalFilteredOptions === 0 ? (
              <li className="space-y-2 px-3 py-4 text-center text-xs text-slate-500">
                <p>
                  {allOptions.length === 0
                    ? 'Belum ada master shift aktif di server.'
                    : 'Tidak ada shift yang cocok dengan pencarian.'}
                </p>
                {allOptions.length === 0 && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Muat Ulang
                  </button>
                )}
              </li>
            ) : (
              filteredGroups.map((group) => (
                <li key={group.label} role="presentation">
                  <div className="sticky top-0 z-10 border-y border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 first:border-t-0">
                    {group.label}
                  </div>
                  <ul role="group" aria-label={group.label} className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const isSelected = selectedSet.has(item.value);
                      return (
                        <li key={item.value}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => toggleOption(item.value)}
                            className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-accent-50/70 text-brand-900'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                isSelected
                                  ? 'border-accent-600 bg-accent-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && (
                                <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-800">{item.name}</span>
                                {item.code && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                    {item.code}
                                  </span>
                                )}
                              </div>
                              {item.shiftIn && item.shiftOut ? (
                                <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                                  {item.shiftIn}–{item.shiftOut}
                                </div>
                              ) : (
                                item.hint && (
                                  <div className="mt-0.5 text-[11px] text-slate-400">
                                    {item.hint}
                                  </div>
                                )
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))
            )}
          </ul>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span>{count > 0 ? `${count} shift dipilih.` : 'Semua shift ditampilkan.'}</span>
            <div className="flex items-center gap-2.5">
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="font-semibold text-red-600 hover:text-red-700"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                }}
                className="font-semibold text-accent-700 hover:text-accent-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AccountSettings({ employees = [], onRefreshEmployees }) {
  const [accounts, setAccounts] = useState(() => (USE_MOCK ? MOCK_ACCOUNTS : []));
  const [shifts, setShifts] = useState(() =>
    USE_MOCK ? MOCK_SHIFTS : { normal: [], ramadhan: [] }
  );
  const [shiftLoading, setShiftLoading] = useState(!USE_MOCK);
  const [shiftLoadError, setShiftLoadError] = useState('');
  const [serverNextEmployeeNo, setServerNextEmployeeNo] = useState('');
  const [loading, setLoading] = useState(!USE_MOCK);
  const [pageError, setPageError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [shiftFilters, setShiftFilters] = useState([]);

  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isHrRole = formData.role === 'hr';
  const isNewRecord = !editingAccount && !formData.employeeId;
  const showEmploymentTypeField = isNewRecord;
  const needsEmploymentType = isNewRecord && !isHrRole;
  const needsOrgAndShifts = isNewRecord && !isHrRole;

  const autoEmployeeNo = useMemo(
    () => serverNextEmployeeNo || computeNextEmployeeNo(employees, accounts),
    [serverNextEmployeeNo, employees, accounts]
  );

  const currentEmployeeMeta = useMemo(() => {
    if (editingAccount) return editingAccount;
    if (!formData.employeeId) return null;
    return employees.find((item) => String(item.id) === String(formData.employeeId)) || null;
  }, [editingAccount, formData.employeeId, employees]);

  const currentSelectableNormalIds = useMemo(() => {
    if (!currentEmployeeMeta) return [];
    const raw = getRawShiftIds(currentEmployeeMeta, 'normal');
    return raw.filter((id) => shifts.normal.some((s) => String(s.id) === id));
  }, [currentEmployeeMeta, shifts.normal]);

  const currentSelectableRamadhanIds = useMemo(() => {
    if (!currentEmployeeMeta) return [];
    const raw = getRawShiftIds(currentEmployeeMeta, 'ramadhan');
    return raw.filter((id) => shifts.ramadhan.some((s) => String(s.id) === id));
  }, [currentEmployeeMeta, shifts.ramadhan]);

  const hasLegacyDepartment = Boolean(
    currentEmployeeMeta?.department && !DEPARTMENTS.includes(currentEmployeeMeta.department)
  );
  const hasLegacyNormalShift = Boolean(
    shifts.normal.length > 0 &&
      getRawShiftIds(currentEmployeeMeta, 'normal').some(
        (id) => !shifts.normal.some((s) => String(s.id) === id)
      )
  );
  const hasLegacyRamadhanShift = Boolean(
    shifts.ramadhan.length > 0 &&
      getRawShiftIds(currentEmployeeMeta, 'ramadhan').some(
        (id) => !shifts.ramadhan.some((s) => String(s.id) === id)
      )
  );

  const applyShiftPayload = useCallback((payload = {}) => {
    const list = Array.isArray(payload.data) ? payload.data : [];
    setShifts({
      normal: Array.isArray(payload.normal)
        ? payload.normal
        : list.filter((s) => !s.isRamadhan),
      ramadhan: Array.isArray(payload.ramadhan)
        ? payload.ramadhan
        : list.filter((s) => s.isRamadhan),
    });
  }, []);

  const reloadShifts = useCallback(async () => {
    if (USE_MOCK) return;
    setShiftLoading(true);
    try {
      const payload = await shiftApi.list();
      applyShiftPayload(payload);
      setShiftLoadError('');
    } catch (err) {
      setShiftLoadError(err?.message || 'Gagal memuat daftar shift.');
    } finally {
      setShiftLoading(false);
    }
  }, [applyShiftPayload]);

  useEffect(() => {
    if (USE_MOCK) return;
    let active = true;
    setLoading(true);
    setShiftLoading(true);

    Promise.allSettled([accountApi.list(), shiftApi.list()])
      .then(([accRes, shiftRes]) => {
        if (!active) return;

        if (accRes.status === 'fulfilled') {
          setAccounts(accRes.value.data || []);
          if (accRes.value.nextEmployeeNo) setServerNextEmployeeNo(accRes.value.nextEmployeeNo);
          setPageError('');
        } else {
          setPageError(accRes.reason?.message || 'Gagal memuat daftar akun.');
        }

        if (shiftRes.status === 'fulfilled') {
          applyShiftPayload(shiftRes.value);
          setShiftLoadError('');
        } else {
          setShiftLoadError(shiftRes.reason?.message || 'Gagal memuat daftar shift.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setShiftLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [applyShiftPayload]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !submitting) setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, submitting]);

  const toggleRowPassword = (id) => {
    setVisiblePasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPassword = async (id, password) => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Abaikan jika browser memblokir clipboard
    }
  };

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let generated = 'YFI-';
    for (let i = 0; i < 8; i += 1) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: generated }));
    setShowModalPassword(true);
  };

  const openAddModal = () => {
    setEditingAccount(null);
    setFormData({
      ...INITIAL_FORM,
      employeeNo: autoEmployeeNo,
    });
    setFormError('');
    setShowModalPassword(false);
    setIsModalOpen(true);
  };

  const openEditModal = (account) => {
    const matchedDept = DEPARTMENTS.includes(account.department) ? account.department : '';
    const matchedNormalIds = getRawShiftIds(account, 'normal')
      .filter((id) => shifts.normal.some((s) => String(s.id) === id))
      .slice(0, REQUIRED_SHIFT_COUNT);
    const matchedRamadhanIds = getRawShiftIds(account, 'ramadhan')
      .filter((id) => shifts.ramadhan.some((s) => String(s.id) === id))
      .slice(0, REQUIRED_SHIFT_COUNT);

    setEditingAccount(account);
    setFormData({
      employeeId: account.employeeId ? String(account.employeeId) : '',
      employeeNo: account.employeeNo || '-',
      employeeName: account.employeeName || '',
      email: account.email || '',
      password: account.password || '',
      role: account.role || 'peserta',
      employmentType: account.role === 'hr' ? '' : account.employmentType || '',
      department: matchedDept,
      shiftIds: matchedNormalIds,
      ramadhanShiftIds: matchedRamadhanIds,
    });
    setFormError('');
    setShowModalPassword(false);
    setIsModalOpen(true);
  };

  const handleRoleChange = (nextRole) => {
    setFormData((prev) => ({
      ...prev,
      role: nextRole,
      employmentType: nextRole === 'hr' ? '' : prev.employmentType || 'Magang',
      department: nextRole === 'hr' && !prev.department ? 'HRGA' : prev.department,
    }));
  };

  const handleSelectEmployee = (selectedId) => {
    if (!selectedId) {
      setFormData((prev) => ({
        ...prev,
        employeeId: '',
        employeeNo: editingAccount ? editingAccount.employeeNo || '-' : autoEmployeeNo,
        employmentType: prev.role === 'hr' ? '' : prev.employmentType || 'Magang',
      }));
      return;
    }

    const emp = employees.find((item) => String(item.id) === String(selectedId));
    if (emp) {
      const matchedDept = DEPARTMENTS.includes(emp.department) ? emp.department : '';
      const matchedNormalIds = getRawShiftIds(emp, 'normal')
        .filter((id) => shifts.normal.some((s) => String(s.id) === id))
        .slice(0, REQUIRED_SHIFT_COUNT);
      const matchedRamadhanIds = getRawShiftIds(emp, 'ramadhan')
        .filter((id) => shifts.ramadhan.some((s) => String(s.id) === id))
        .slice(0, REQUIRED_SHIFT_COUNT);

      setFormData((prev) => ({
        ...prev,
        employeeId: String(emp.id),
        employeeNo: emp.employeeNo || autoEmployeeNo,
        employeeName: emp.name || prev.employeeName,
        email: emp.email || prev.email,
        role: 'peserta',
        employmentType: emp.employmentType || 'Magang',
        department: matchedDept,
        shiftIds: matchedNormalIds,
        ramadhanShiftIds: matchedRamadhanIds,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.employeeName.trim() || !formData.email.trim()) {
      setFormError('Employee Name dan Email wajib diisi.');
      return;
    }
    if (!editingAccount && !formData.password.trim()) {
      setFormError('Password wajib diisi untuk akun baru.');
      return;
    }
    if (needsEmploymentType && !EMPLOYMENT_TYPES.includes(formData.employmentType)) {
      setFormError('Tipe Peserta wajib dipilih (Magang, Outsourcing, atau Driver).');
      return;
    }
    if (needsOrgAndShifts && !DEPARTMENTS.includes(formData.department)) {
      setFormError('Department wajib dipilih.');
      return;
    }

    const normalCount = formData.shiftIds.length;
    const ramadhanCount = formData.ramadhanShiftIds.length;

    if (needsOrgAndShifts && normalCount !== REQUIRED_SHIFT_COUNT) {
      setFormError(`Shift Normal wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan.`);
      return;
    }
    if (needsOrgAndShifts && ramadhanCount !== REQUIRED_SHIFT_COUNT) {
      setFormError(`Shift Ramadhan wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan.`);
      return;
    }
    if (!needsOrgAndShifts && normalCount > 0 && normalCount !== REQUIRED_SHIFT_COUNT) {
      setFormError(
        `Shift Normal wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan (saat ini ${normalCount}/${REQUIRED_SHIFT_COUNT}).`
      );
      return;
    }
    if (!needsOrgAndShifts && ramadhanCount > 0 && ramadhanCount !== REQUIRED_SHIFT_COUNT) {
      setFormError(
        `Shift Ramadhan wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan (saat ini ${ramadhanCount}/${REQUIRED_SHIFT_COUNT}).`
      );
      return;
    }
    if (
      editingAccount &&
      !isHrRole &&
      currentSelectableNormalIds.length === REQUIRED_SHIFT_COUNT &&
      normalCount === 0
    ) {
      setFormError(`Shift Normal wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan.`);
      return;
    }
    if (
      editingAccount &&
      !isHrRole &&
      currentSelectableRamadhanIds.length === REQUIRED_SHIFT_COUNT &&
      ramadhanCount === 0
    ) {
      setFormError(`Shift Ramadhan wajib dipilih tepat ${REQUIRED_SHIFT_COUNT} pilihan.`);
      return;
    }

    const normalizedNormalIds =
      normalCount === REQUIRED_SHIFT_COUNT ? formData.shiftIds.map(Number) : null;
    const normalizedRamadhanIds =
      ramadhanCount === REQUIRED_SHIFT_COUNT ? formData.ramadhanShiftIds.map(Number) : null;

    const payload = {
      employeeId: formData.employeeId ? Number(formData.employeeId) : null,
      employeeNo: formData.employeeNo || autoEmployeeNo,
      employeeName: formData.employeeName.trim(),
      email: formData.email.trim(),
      password: formData.password.trim(),
      role: formData.role,
      employmentType: needsEmploymentType ? formData.employmentType : null,
      department: formData.department || null,
      shiftId: normalizedNormalIds ? normalizedNormalIds[0] : null,
      shiftIds: normalizedNormalIds,
      ramadhanShiftId: normalizedRamadhanIds ? normalizedRamadhanIds[0] : null,
      ramadhanShiftIds: normalizedRamadhanIds,
    };

    if (USE_MOCK) {
      const pickedNormals = normalizedNormalIds
        ? orderSelectedShifts(
            normalizedNormalIds
              .map((id) => shifts.normal.find((s) => Number(s.id) === id))
              .filter(Boolean)
          )
        : null;
      const pickedRamadhans = normalizedRamadhanIds
        ? orderSelectedShifts(
            normalizedRamadhanIds
              .map((id) => shifts.ramadhan.find((s) => Number(s.id) === id))
              .filter(Boolean)
          )
        : null;

      if (editingAccount) {
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.id === editingAccount.id
              ? {
                  ...acc,
                  ...payload,
                  employmentType: payload.role === 'hr' ? null : acc.employmentType,
                  password: payload.password || acc.password,
                  department: payload.department ?? acc.department,
                  shiftId: pickedNormals ? pickedNormals[0].id : acc.shiftId,
                  shiftName: pickedNormals ? pickedNormals[0].name : acc.shiftName,
                  shiftCode: pickedNormals ? pickedNormals[0].code : acc.shiftCode,
                  shiftIn: pickedNormals ? pickedNormals[0].shiftIn : acc.shiftIn,
                  shiftOut: pickedNormals ? pickedNormals[0].shiftOut : acc.shiftOut,
                  normalShiftIds: pickedNormals ? pickedNormals.map((s) => s.id) : acc.normalShiftIds,
                  normalShifts: pickedNormals ?? acc.normalShifts,
                  ramadhanShiftId: pickedRamadhans ? pickedRamadhans[0].id : acc.ramadhanShiftId,
                  ramadhanShiftName: pickedRamadhans ? pickedRamadhans[0].name : acc.ramadhanShiftName,
                  ramadhanShiftCode: pickedRamadhans ? pickedRamadhans[0].code : acc.ramadhanShiftCode,
                  ramadhanShiftIn: pickedRamadhans ? pickedRamadhans[0].shiftIn : acc.ramadhanShiftIn,
                  ramadhanShiftOut: pickedRamadhans ? pickedRamadhans[0].shiftOut : acc.ramadhanShiftOut,
                  ramadhanShiftIds: pickedRamadhans
                    ? pickedRamadhans.map((s) => s.id)
                    : acc.ramadhanShiftIds,
                  ramadhanShifts: pickedRamadhans ?? acc.ramadhanShifts,
                }
              : acc
          )
        );
      } else {
        const defaultNormals =
          pickedNormals ?? [MOCK_SHIFTS.normal[0], MOCK_SHIFTS.normal[1]];
        const defaultRamadhans =
          pickedRamadhans ?? [MOCK_SHIFTS.ramadhan[0], MOCK_SHIFTS.ramadhan[1]];

        setAccounts((prev) => [
          {
            id: Date.now(),
            ...payload,
            department: payload.department ?? (payload.role === 'hr' ? 'HRGA' : null),
            shiftId: defaultNormals[0].id,
            shiftName: defaultNormals[0].name,
            shiftCode: defaultNormals[0].code,
            shiftIn: defaultNormals[0].shiftIn,
            shiftOut: defaultNormals[0].shiftOut,
            normalShiftIds: defaultNormals.map((s) => s.id),
            normalShifts: defaultNormals,
            ramadhanShiftId: defaultRamadhans[0].id,
            ramadhanShiftName: defaultRamadhans[0].name,
            ramadhanShiftCode: defaultRamadhans[0].code,
            ramadhanShiftIn: defaultRamadhans[0].shiftIn,
            ramadhanShiftOut: defaultRamadhans[0].shiftOut,
            ramadhanShiftIds: defaultRamadhans.map((s) => s.id),
            ramadhanShifts: defaultRamadhans,
          },
          ...prev,
        ]);
      }
      setIsModalOpen(false);
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      if (editingAccount) {
        const res = await accountApi.update(editingAccount.id, payload);
        if (res?.data) {
          setAccounts((prev) =>
            prev.map((acc) => (acc.id === editingAccount.id ? res.data : acc))
          );
        }
        if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
      } else {
        const res = await accountApi.create(payload);
        if (res?.data) {
          setAccounts((prev) => [res.data, ...prev]);
        }
        if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
      }
      if (onRefreshEmployees) {
        try {
          await onRefreshEmployees();
        } catch {
          // Abaikan jika refresh direktori gagal setelah akun berhasil disimpan
        }
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Gagal menyimpan data akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (account) => {
    if (!window.confirm(`Hapus akun ${account.employeeName} (${account.email})?`)) return;

    if (USE_MOCK) {
      setAccounts((prev) => prev.filter((acc) => acc.id !== account.id));
      return;
    }

    try {
      const res = await accountApi.remove(account.id);
      setAccounts((prev) => prev.filter((acc) => acc.id !== account.id));
      if (res?.nextEmployeeNo) setServerNextEmployeeNo(res.nextEmployeeNo);
    } catch (err) {
      setPageError(err.message || 'Gagal menghapus akun.');
    }
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      roleFilter ||
      employmentTypeFilter ||
      departmentFilter ||
      shiftFilters.length > 0
  );

  const handleRoleFilterChange = (nextRole) => {
    setRoleFilter(nextRole);
    if (nextRole === 'hr') {
      setEmploymentTypeFilter('');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setRoleFilter('');
    setEmploymentTypeFilter('');
    setDepartmentFilter('');
    setShiftFilters([]);
  };

  const employmentTypeOptions = useMemo(() => {
    const list = [...EMPLOYMENT_TYPES];
    const existing = new Set(list);

    for (const acc of accounts) {
      if (acc.role !== 'peserta') continue;
      const type = (acc.employmentType || '').trim();
      if (type && !existing.has(type)) {
        existing.add(type);
        list.push(type);
      }
    }

    return list;
  }, [accounts]);

  const shiftFilterGroups = useMemo(() => {
    const toItem = (s) => ({
      value: getShiftFilterKey(s),
      name: s.name || 'Shift',
      code: s.code || '',
      shiftIn: s.shiftIn || '',
      shiftOut: s.shiftOut || '',
      label: formatShiftFilterLabel(s),
    });

    const groups = [];
    const normalItems = shifts.normal.map(toItem);
    if (normalItems.length > 0) {
      groups.push({ label: 'Shift Normal', items: normalItems });
    }

    const ramadhanItems = shifts.ramadhan.map(toItem);
    if (ramadhanItems.length > 0) {
      groups.push({ label: 'Shift Ramadhan', items: ramadhanItems });
    }

    groups.push({
      label: 'Status',
      items: [
        {
          value: '__none__',
          name: 'Belum dipilih',
          code: '',
          shiftIn: '',
          shiftOut: '',
          label: 'Belum dipilih',
          hint: 'Belum memiliki shift normal & Ramadhan',
        },
        {
          value: '__no_ramadhan__',
          name: 'Ramadhan belum dipilih',
          code: '',
          shiftIn: '',
          shiftOut: '',
          label: 'Ramadhan belum dipilih',
          hint: 'Belum memiliki shift Ramadhan',
        },
      ],
    });

    return groups;
  }, [shifts.normal, shifts.ramadhan]);

  const shiftFilterSet = useMemo(() => new Set(shiftFilters), [shiftFilters]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const normalList = getAccountShiftList(acc, 'normal');
      const ramadhanList = getAccountShiftList(acc, 'ramadhan');

      const normalText = normalList.map((s) => `${s.name || ''} ${s.code || ''}`).join(' ');
      const ramadhanText = ramadhanList.map((s) => `${s.name || ''} ${s.code || ''}`).join(' ');
      const visibleEmploymentType =
        acc.role === 'peserta' ? (acc.employmentType || '').trim() : '';

      const matchText =
        !q ||
        (acc.employeeName || '').toLowerCase().includes(q) ||
        (acc.employeeNo || '').toLowerCase().includes(q) ||
        (acc.email || '').toLowerCase().includes(q) ||
        (acc.department || '').toLowerCase().includes(q) ||
        visibleEmploymentType.toLowerCase().includes(q) ||
        normalText.toLowerCase().includes(q) ||
        ramadhanText.toLowerCase().includes(q);

      const matchRole = !roleFilter || acc.role === roleFilter;

      const matchEmploymentType =
        !employmentTypeFilter ||
        (employmentTypeFilter === '__none__'
          ? acc.role === 'peserta' && !visibleEmploymentType
          : acc.role === 'peserta' && visibleEmploymentType === employmentTypeFilter);

      const matchDepartment =
        !departmentFilter ||
        (departmentFilter === '__none__'
          ? !(acc.department || '').trim()
          : (acc.department || '').trim() === departmentFilter);

      const accountShiftKeys = [...normalList, ...ramadhanList].map(getShiftFilterKey);
      const matchShift =
        shiftFilterSet.size === 0 ||
        (shiftFilterSet.has('__none__') &&
          normalList.length === 0 &&
          ramadhanList.length === 0) ||
        (shiftFilterSet.has('__no_ramadhan__') && ramadhanList.length === 0) ||
        accountShiftKeys.some((key) => key && shiftFilterSet.has(key));

      return matchText && matchRole && matchEmploymentType && matchDepartment && matchShift;
    });
  }, [accounts, searchQuery, roleFilter, employmentTypeFilter, departmentFilter, shiftFilterSet]);

  return (
    <>
      <PageHeader
        title="Account Settings"
        description="Kelola daftar akun terdaftar, Employee Name, department, jadwal shift normal & Ramadhan, serta kredensial login."
      >
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-accent-700"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Tambah Akun
        </button>
      </PageHeader>

      {pageError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {pageError}
        </div>
      )}

      {shiftLoadError && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          <span>Daftar master shift belum bisa dimuat: {shiftLoadError}</span>
          <button
            type="button"
            onClick={reloadShifts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Muat Ulang
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div
        role="search"
        className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        {/* Baris 1: Search full width */}
        <div className="relative w-full">
          <label htmlFor="account-search" className="sr-only">
            Cari akun terdaftar
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="account-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, nomor peserta, email, department, tipe, atau shift..."
            className={`${inputCls} pl-10`}
          />
        </div>

        {/* Baris 2: 4 Filter + Tombol Reset */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
          <div className="grid flex-1 grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* 1. Filter Role */}
            <div>
              <label
                htmlFor="filter-role"
                className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Role
              </label>
              <select
                id="filter-role"
                value={roleFilter}
                onChange={(e) => handleRoleFilterChange(e.target.value)}
                className={inputCls}
              >
                <option value="">Semua role</option>
                <option value="hr">HR Administrator</option>
                <option value="peserta">Peserta</option>
              </select>
            </div>

            {/* 2. Filter Tipe Peserta */}
            <div>
              <label
                htmlFor="filter-employment-type"
                className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Tipe Peserta
              </label>
              <select
                id="filter-employment-type"
                value={roleFilter === 'hr' ? '' : employmentTypeFilter}
                onChange={(e) => setEmploymentTypeFilter(e.target.value)}
                disabled={roleFilter === 'hr'}
                className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-300`}
              >
                <option value="">
                  {roleFilter === 'hr' ? 'Tidak berlaku (HR)' : 'Semua tipe peserta'}
                </option>
                {roleFilter !== 'hr' && (
                  <>
                    {employmentTypeOptions.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                    <option value="__none__">Belum diatur</option>
                  </>
                )}
              </select>
            </div>

            {/* 3. Filter Department */}
            <div>
              <label
                htmlFor="filter-department"
                className="mb-1 flex h-4 items-center text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Department
              </label>
              <select
                id="filter-department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className={inputCls}
              >
                <option value="">Semua department</option>
                <optgroup label="Departemen Standar">
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Status">
                  <option value="__none__">Belum dipilih</option>
                </optgroup>
              </select>
            </div>

            {/* 4. Filter Shift (Multiple Combobox) */}
            <ShiftFilterCombobox
              id="filter-shift"
              label="Shift"
              groups={shiftFilterGroups}
              selectedValues={shiftFilters}
              onChange={setShiftFilters}
              placeholder="Semua shift"
              loading={shiftLoading}
              loadError={shiftLoadError}
              onRetry={reloadShifts}
            />
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            disabled={!hasActiveFilters}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 lg:mt-5 lg:w-auto"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      <p className="mb-2.5 text-sm text-slate-600" aria-live="polite">
        Showing <span className="font-semibold text-brand-900">{filteredAccounts.length}</span> of{' '}
        {accounts.length} registered accounts.
      </p>

      {/* Tabel List Akun Terdaftar */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">No.</th>
              <th scope="col" className="px-4 py-3 font-semibold">Employee Name</th>
              <th scope="col" className="px-4 py-3 font-semibold">Dept &amp; Shift</th>
              <th scope="col" className="px-4 py-3 font-semibold">Email</th>
              <th scope="col" className="px-4 py-3 font-semibold">Password</th>
              <th scope="col" className="px-4 py-3 font-semibold">Role</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  Memuat daftar akun...
                </td>
              </tr>
            ) : filteredAccounts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-600">
                  Tidak ada akun terdaftar yang cocok dengan pencarian atau filter.
                </td>
              </tr>
            ) : (
              filteredAccounts.map((account, index) => {
                const isVisible = !!visiblePasswords[account.id];
                const isCopied = copiedId === account.id;
                const hasPlainPassword = Boolean(account.password);
                const normalList = getAccountShiftList(account, 'normal');
                const ramadhanList = getAccountShiftList(account, 'ramadhan');

                return (
                  <tr key={account.id} className="transition-colors duration-150 hover:bg-accent-50/40">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{index + 1}</td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="block font-semibold text-accent-700">
                        {account.employeeName}
                      </span>
                      {account.employeeNo && (
                        <span className="block font-mono text-xs text-slate-500">
                          {account.employeeNo}
                          {account.role === 'peserta' && account.employmentType && (
                            <span className="font-sans text-slate-400">
                              {' '}· {account.employmentType}
                            </span>
                          )}
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-800">
                        {account.department || <span className="italic text-slate-400">Belum dipilih</span>}
                      </div>
                      <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-600">
                        {normalList.length > 0 ? (
                          normalList.map((s, idx) => (
                            <div key={s.id || idx}>
                              <span className="font-sans font-semibold text-slate-500">
                                {idx === 0 ? 'N:' : '·'}
                              </span>{' '}
                              {s.name} ({s.shiftIn}–{s.shiftOut})
                            </div>
                          ))
                        ) : (
                          <div>
                            <span className="font-sans font-semibold text-slate-500">N:</span> -
                          </div>
                        )}
                      </div>
                      <div className="mt-1 space-y-0.5 font-mono text-[11px] text-amber-700">
                        {ramadhanList.length > 0 ? (
                          ramadhanList.map((s, idx) => (
                            <div key={s.id || idx}>
                              <span className="font-sans font-semibold text-amber-600">
                                {idx === 0 ? 'RM:' : '·'}
                              </span>{' '}
                              {s.name} ({s.shiftIn}–{s.shiftOut})
                            </div>
                          ))
                        ) : (
                          <div>
                            <span className="font-sans font-semibold text-amber-600">RM:</span>{' '}
                            <span className="font-sans italic text-slate-400">Belum dipilih</span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                      {account.email}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      {hasPlainPassword ? (
                        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                          <span className="min-w-[120px] font-mono text-xs text-slate-800">
                            {isVisible ? account.password : '••••••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRowPassword(account.id)}
                            title={isVisible ? 'Sembunyikan password' : 'Tampilkan password'}
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                          >
                            {isVisible ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyPassword(account.id, account.password)}
                            title="Salin password"
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-accent-700"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs italic text-slate-400">
                          Terenkripsi (klik Edit untuk atur ulang)
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          account.role === 'hr'
                            ? 'bg-brand-50 text-brand-800'
                            : 'bg-accent-50 text-accent-700'
                        }`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {ROLE_LABELS[account.role] || account.role}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(account)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-accent-400 hover:bg-accent-50 hover:text-accent-700"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(account)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Akun */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-brand-900">
                  {editingAccount ? 'Edit Akun Pengguna' : 'Tambah Akun Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Hubungkan Employee Name dengan department, pasangan 2 jadwal shift, dan kredensial login.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              {employees.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Pilih dari Peserta Directory (Opsional)
                  </label>
                  <select
                    value={formData.employeeId}
                    onChange={(e) => handleSelectEmployee(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">-- Buat Employee Number baru otomatis --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employeeNo} — {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Employee Number
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-accent-700">
                    <Hash className="h-3 w-3" aria-hidden="true" />
                    Otomatis
                  </span>
                </div>
                <input
                  type="text"
                  value={formData.employeeNo}
                  readOnly
                  className={`${inputCls} cursor-not-allowed bg-slate-50 font-mono font-semibold text-brand-900`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Employee Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.employeeName}
                  onChange={(e) => setFormData({ ...formData, employeeName: e.target.value })}
                  placeholder="Contoh: Budi Santoso"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="nama@yahata.co.id"
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Password {!editingAccount && <span className="text-red-500">*</span>}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent-600 hover:text-accent-700"
                  >
                    <KeyRound className="h-3 w-3" aria-hidden="true" />
                    Generate Otomatis
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showModalPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={
                      editingAccount ? 'Biarkan jika tidak ingin diubah' : 'Minimal 6 karakter'
                    }
                    className={`${inputCls} pr-10 font-mono`}
                    required={!editingAccount}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showModalPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className={showEmploymentTypeField ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : ''}>
                <div>
                  <label
                    htmlFor="account-role"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Role
                  </label>
                  <select
                    id="account-role"
                    value={formData.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className={inputCls}
                  >
                    <option value="peserta">Peserta</option>
                    <option value="hr">HR Administrator</option>
                  </select>
                </div>

                {showEmploymentTypeField && (
                  <div>
                    <label
                      htmlFor="account-employment-type"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Tipe Peserta {!isHrRole && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      id="account-employment-type"
                      value={isHrRole ? '' : formData.employmentType}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, employmentType: e.target.value }))
                      }
                      disabled={isHrRole}
                      required={!isHrRole}
                      className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-300`}
                    >
                      {isHrRole ? (
                        <option value="">Tidak berlaku untuk HR</option>
                      ) : (
                        EMPLOYMENT_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))
                      )}
                    </select>
                    {isHrRole && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Dinonaktifkan untuk role HR Administrator.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Department */}
              <div>
                <label
                  htmlFor="account-department"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Department {needsOrgAndShifts && <span className="text-red-500">*</span>}
                </label>
                <select
                  id="account-department"
                  value={formData.department}
                  onChange={(e) => setFormData((prev) => ({ ...prev, department: e.target.value }))}
                  required={needsOrgAndShifts}
                  className={inputCls}
                >
                  <option value="">-- Pilih Department --</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                {hasLegacyDepartment && !formData.department && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Saat ini: <span className="font-semibold">{currentEmployeeMeta.department}</span>.
                    Biarkan kosong untuk mempertahankan, atau pilih opsi baru di atas.
                  </p>
                )}
              </div>

              {/* Multiple Combobox: Shift Normal & Shift Ramadhan (Wajib Tepat 2) */}
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <ShiftMultiCombobox
                  id="account-shift-normal"
                  label="Shift Normal"
                  required={needsOrgAndShifts}
                  options={shifts.normal}
                  selectedIds={formData.shiftIds}
                  onChange={(nextIds) => setFormData((prev) => ({ ...prev, shiftIds: nextIds }))}
                  maxSelect={REQUIRED_SHIFT_COUNT}
                  placeholder="-- Pilih tepat 2 Shift Normal --"
                  loading={shiftLoading}
                  loadError={shiftLoadError}
                  onRetry={reloadShifts}
                  legacyWarning={
                    hasLegacyNormalShift
                      ? `Saat ini: ${currentEmployeeMeta.shiftName || 'Shift lama'}${
                          currentEmployeeMeta.shiftIn
                            ? ` (${currentEmployeeMeta.shiftIn}–${currentEmployeeMeta.shiftOut})`
                            : ''
                        }. Pilih ulang 2 shift aktif untuk mengganti.`
                      : null
                  }
                  helperText="Contoh: OFFICE + OFFICE JUMAT."
                />

                <ShiftMultiCombobox
                  id="account-shift-ramadhan"
                  label="Shift Ramadhan"
                  required={needsOrgAndShifts}
                  options={shifts.ramadhan}
                  selectedIds={formData.ramadhanShiftIds}
                  onChange={(nextIds) =>
                    setFormData((prev) => ({ ...prev, ramadhanShiftIds: nextIds }))
                  }
                  maxSelect={REQUIRED_SHIFT_COUNT}
                  placeholder="-- Pilih tepat 2 Shift Ramadhan --"
                  loading={shiftLoading}
                  loadError={shiftLoadError}
                  onRetry={reloadShifts}
                  legacyWarning={
                    hasLegacyRamadhanShift
                      ? `Saat ini: ${currentEmployeeMeta.ramadhanShiftName || 'Shift lama'}. Pilih ulang 2 shift Ramadhan aktif untuk mengganti.`
                      : null
                  }
                  helperText={
                    isHrRole && isNewRecord
                      ? 'Opsional untuk HR; kosongkan untuk memakai pasangan shift default.'
                      : 'Contoh: OFFICE RM + OFFICE JUMAT RM.'
                  }
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800 disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingAccount
                      ? 'Simpan Perubahan'
                      : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}