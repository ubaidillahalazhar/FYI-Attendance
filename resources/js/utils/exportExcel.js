import ExcelJS from 'exceljs';

export const ATTENDANCE_HEADERS = [
  'No.',
  'Employee No.',
  'Employee Name',
  'Date',
  'Position',
  'Shift Name',
  'Shift In',
  'Shift Out',
  'Actual In',
  'Actual Out',
  'Minute In',
  'Minute Out',
  'Actual Working Minute',
  'Shift Schedule Minute',
  'Remark',
  'Early Out (Minute)',
  'Potongan Early Out',
  'Overtime Reason',
  'Overtime Start',
  'Overtime End',
  'Overtime Minute(s)',
  'Overtime Hour(s)',
];

const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TOTAL_COLS = ATTENDANCE_HEADERS.length;
const LEAVE_STATUSES = new Set(['Izin', 'Sakit', 'Cuti']);

const COLORS = {
  brandDark: 'FF1E293B',
  brandMuted: 'FFE2E8F0',
  white: 'FFFFFFFF',
  zebra: 'FFF8FAFC',
  metaLabelBg: 'FFF1F5F9',
  metaLabelText: 'FF334155',
  bodyText: 'FF0F172A',
  mutedText: 'FF64748B',
  subtleText: 'FF94A3B8',
  border: 'FFCBD5E1',
  borderLight: 'FFE2E8F0',
  totalBg: 'FFEEF2FF',
  otText: 'FF3730A3',
  roseText: 'FFBE123C',
  amberText: 'FFB45309',
  emeraldText: 'FF047857',
};

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.borderLight } },
  left: { style: 'thin', color: { argb: COLORS.borderLight } },
  bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
  right: { style: 'thin', color: { argb: COLORS.borderLight } },
};

const META_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.border } },
  left: { style: 'thin', color: { argb: COLORS.border } },
  bottom: { style: 'thin', color: { argb: COLORS.border } },
  right: { style: 'thin', color: { argb: COLORS.border } },
};

const HEADER_BORDER = {
  top: { style: 'medium', color: { argb: COLORS.brandDark } },
  left: { style: 'thin', color: { argb: 'FF475569' } },
  bottom: { style: 'medium', color: { argb: COLORS.brandDark } },
  right: { style: 'thin', color: { argb: 'FF475569' } },
};

const TOTAL_BORDER = {
  top: { style: 'medium', color: { argb: COLORS.brandDark } },
  left: { style: 'thin', color: { argb: COLORS.border } },
  bottom: { style: 'double', color: { argb: COLORS.brandDark } },
  right: { style: 'thin', color: { argb: COLORS.border } },
};

const BASE_COL_WIDTHS = [
  6,  // A: No.
  16, // B: Employee No.
  24, // C: Employee Name
  13, // D: Date
  22, // E: Position
  16, // F: Shift Name
  10, // G: Shift In
  10, // H: Shift Out
  13, // I: Actual In
  13, // J: Actual Out
  11, // K: Minute In
  11, // L: Minute Out
  15, // M: Actual Working Minute
  15, // N: Shift Schedule Minute
  16, // O: Remark
  13, // P: Early Out (Minute)
  14, // Q: Potongan Early Out
  28, // R: Overtime Reason
  12, // S: Overtime Start
  12, // T: Overtime End
  14, // U: Overtime Minute(s)
  14, // V: Overtime Hour(s)
];

const MAX_COL_WIDTHS = {
  3: 32,  // Employee Name
  5: 30,  // Position
  6: 24,  // Shift Name
  18: 44, // Overtime Reason
};

function sanitizeSheetName(name) {
  const cleaned = String(name || 'Attendance Report')
    .replace(/[\\/?*:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Attendance Report').slice(0, 31);
}

function normalizeXlsxFilename(filename) {
  const raw = String(filename || 'attendance-report.xlsx')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-');
  const withoutOldExt = raw.replace(/\.(csv|xls)$/i, '');
  return /\.xlsx$/i.test(withoutOldExt) ? withoutOldExt : `${withoutOldExt}.xlsx`;
}

function parseIsoDateToUtc(iso) {
  const match = String(iso ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
}

function formatDisplayDate(iso) {
  const match = String(iso ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso || '-';
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return iso || '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatPrintedAt() {
  return new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' WIB';
}

function derivePeriodLabel(records) {
  const dates = records
    .map((r) => String(r?.date ?? '').slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  if (dates.length === 0) return 'Semua Periode';
  const first = formatDisplayDate(dates[0]);
  const last = formatDisplayDate(dates[dates.length - 1]);
  return dates[0] === dates[dates.length - 1] ? first : `${first} – ${last}`;
}

function getRemarkStyle(remark) {
  const r = String(remark || '').trim();
  if (r === 'On Time') return { bg: 'FFDCFCE7', fg: 'FF166534' };
  if (r === 'Late') return { bg: 'FFFEF3C7', fg: 'FF92400E' };
  if (r === 'Early Out') return { bg: 'FFFFE4E6', fg: 'FF9F1239' };
  if (r === 'Absent') return { bg: 'FFFEE2E2', fg: 'FF991B1B' };
  if (r === 'No Clock In' || r === 'No Clock Out') return { bg: 'FFE0E7FF', fg: 'FF3730A3' };
  if (LEAVE_STATUSES.has(r)) return { bg: 'FFE0F2FE', fg: 'FF075985' };
  return null;
}

function styleRange(ws, rowNum, startCol, endCol, styles = {}) {
  for (let col = startCol; col <= endCol; col += 1) {
    const cell = ws.getCell(rowNum, col);
    if (styles.fill) cell.fill = styles.fill;
    if (styles.border) cell.border = styles.border;
    if (styles.font) cell.font = styles.font;
    if (styles.alignment) cell.alignment = styles.alignment;
    if (styles.numFmt) cell.numFmt = styles.numFmt;
  }
}

function writeMetaPair(ws, rowNum, labelRange, labelText, valueRange, valueText) {
  ws.mergeCells(rowNum, labelRange[0], rowNum, labelRange[1]);
  ws.getCell(rowNum, labelRange[0]).value = labelText;
  styleRange(ws, rowNum, labelRange[0], labelRange[1], {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.metaLabelBg } },
    border: META_BORDER,
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.metaLabelText } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });

  ws.mergeCells(rowNum, valueRange[0], rowNum, valueRange[1]);
  ws.getCell(rowNum, valueRange[0]).value = valueText;
  styleRange(ws, rowNum, valueRange[0], valueRange[1], {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.white } },
    border: META_BORDER,
    font: { name: 'Calibri', size: 10, color: { argb: COLORS.bodyText } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true },
  });
}

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Export attendance records to a formatted Excel (.xlsx) workbook.
 * Supports both global Attendance Report and individual employee history via `options`.
 */
export async function exportAttendanceToExcel(
  records = [],
  filename = 'attendance-report.xlsx',
  options = {}
) {
  const safeRecords = Array.isArray(records) ? records : [];
  const employee = options.employee || null;
  const title =
    options.title ||
    (employee
      ? `RIWAYAT PRESENSI — ${String(employee.name || 'KARYAWAN').toUpperCase()}`
      : 'LAPORAN PRESENSI KARYAWAN (ATTENDANCE REPORT)');
  const subtitle =
    options.subtitle || 'PT Yahata Fastener Indonesia — Absensi PKL & Outsourcing';
  const periodLabel = options.periodLabel || derivePeriodLabel(safeRecords);
  const filterInfo = options.filterInfo || 'Semua Peserta & Semua Tipe';
  const sheetName = sanitizeSheetName(
    options.sheetName || (employee ? employee.employeeNo || 'Riwayat Presensi' : 'Attendance Report')
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Absensi PKL & Outsourcing — PT Yahata Fastener Indonesia';
  workbook.created = new Date();
  workbook.modified = new Date();

  const ws = workbook.addWorksheet(sheetName, {
    properties: { defaultRowHeight: 20 },
  });

  // Track max text width per column for auto-sizing
  const colWidths = [...BASE_COL_WIDTHS];
  const trackWidth = (colIdx1Based, text) => {
    if (text === null || text === undefined) return;
    const len = String(text).length + 3;
    const cap = MAX_COL_WIDTHS[colIdx1Based] || 28;
    if (len > colWidths[colIdx1Based - 1]) {
      colWidths[colIdx1Based - 1] = Math.min(cap, len);
    }
  };

  // Row 1: Title Banner
  ws.mergeCells(1, 1, 1, TOTAL_COLS);
  ws.getCell(1, 1).value = title;
  ws.getRow(1).height = 30;
  styleRange(ws, 1, 1, TOTAL_COLS, {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.brandDark } },
    font: { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.white } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });

  // Row 2: Subtitle Banner
  ws.mergeCells(2, 1, 2, TOTAL_COLS);
  ws.getCell(2, 1).value = subtitle;
  ws.getRow(2).height = 19;
  styleRange(ws, 2, 1, TOTAL_COLS, {
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.brandDark } },
    font: { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.brandMuted } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  });

  // Row 3: Spacer
  ws.getRow(3).height = 8;

  // Metadata Block
  const printedAt = formatPrintedAt();
  let nextRow = 4;

  if (employee) {
    const empNameLabel = `${employee.name || '-'} (${employee.employeeNo || '-'})`;
    const posDeptLabel = [employee.position, employee.department].filter(Boolean).join(' · ') || '-';
    const shiftLabel = employee.shiftName
      ? `${employee.shiftName}${employee.shiftIn && employee.shiftOut ? ` (${employee.shiftIn}–${employee.shiftOut})` : ''}`
      : '-';

    ws.getRow(nextRow).height = 20;
    writeMetaPair(ws, nextRow, [1, 2], 'Nama / No.', [3, 9], empNameLabel);
    writeMetaPair(ws, nextRow, [10, 12], 'Tipe Peserta', [13, 16], employee.employmentType || '-');
    writeMetaPair(ws, nextRow, [17, 18], 'Dicetak Pada', [19, 22], printedAt);
    nextRow += 1;

    ws.getRow(nextRow).height = 20;
    writeMetaPair(ws, nextRow, [1, 2], 'Posisi / Dept.', [3, 9], posDeptLabel);
    writeMetaPair(ws, nextRow, [10, 12], 'Default Shift', [13, 16], shiftLabel);
    writeMetaPair(ws, nextRow, [17, 18], 'Periode', [19, 22], periodLabel);
    nextRow += 1;

    ws.getRow(nextRow).height = 20;
    writeMetaPair(ws, nextRow, [1, 2], 'Email', [3, 9], employee.email || '-');
    writeMetaPair(ws, nextRow, [10, 12], 'Total Log', [13, 22], `${safeRecords.length} record`);
    nextRow += 1;
  } else {
    ws.getRow(nextRow).height = 20;
    writeMetaPair(ws, nextRow, [1, 2], 'Periode', [3, 10], periodLabel);
    writeMetaPair(ws, nextRow, [11, 13], 'Dicetak Pada', [14, 22], printedAt);
    nextRow += 1;

    ws.getRow(nextRow).height = 20;
    writeMetaPair(ws, nextRow, [1, 2], 'Filter Aktif', [3, 10], filterInfo);
    writeMetaPair(ws, nextRow, [11, 13], 'Total Data', [14, 22], `${safeRecords.length} record`);
    nextRow += 1;
  }

  // Spacer before KPI strip
  ws.getRow(nextRow).height = 8;
  nextRow += 1;

  const kpiLabelRow = nextRow;
  const kpiValueRow = nextRow + 1;
  ws.getRow(kpiLabelRow).height = 18;
  ws.getRow(kpiValueRow).height = 26;
  nextRow += 2;

  // Spacer before table header
  ws.getRow(nextRow).height = 10;
  nextRow += 1;

  // Table Header Row
  const headerRowNum = nextRow;
  ws.getRow(headerRowNum).height = 30;
  ATTENDANCE_HEADERS.forEach((header, idx) => {
    const col = idx + 1;
    const cell = ws.getCell(headerRowNum, col);
    cell.value = header;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.brandDark } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = HEADER_BORDER;
  });

  // Data Rows & Summary Accumulation
  const dataStartRow = headerRowNum + 1;
  const summary = {
    total: safeRecords.length,
    onTime: 0,
    late: 0,
    earlyOut: 0,
    absent: 0,
    leave: 0,
    totalWorkingMinutes: 0,
    totalScheduleMinutes: 0,
    totalEarlyOutMinutes: 0,
    totalOvertimeMinutes: 0,
    totalOvertimeHours: 0,
  };

  if (safeRecords.length === 0) {
    ws.mergeCells(dataStartRow, 1, dataStartRow, TOTAL_COLS);
    ws.getCell(dataStartRow, 1).value = 'Tidak ada data presensi pada periode/filter ini.';
    ws.getRow(dataStartRow).height = 28;
    styleRange(ws, dataStartRow, 1, TOTAL_COLS, {
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.white } },
      border: THIN_BORDER,
      font: { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.mutedText } },
      alignment: { vertical: 'middle', horizontal: 'center' },
    });
  } else {
    safeRecords.forEach((row, idx) => {
      const rNum = dataStartRow + idx;
      const rowBg = idx % 2 === 1 ? COLORS.zebra : COLORS.white;

      const isLeave = LEAVE_STATUSES.has(row.remark);
      const isAbsent = row.remark === 'Absent';
      const isNoClockIn =
        !isLeave && !isAbsent && Boolean(row.isNoClockIn || row.remark === 'No Clock In');
      const isNoClockOut =
        !isLeave && !isAbsent && Boolean(row.isNoClockOut || row.remark === 'No Clock Out');
      const hasActualIn = Boolean(row.actualIn && row.actualIn !== '-');
      const hasActualOut = Boolean(row.actualOut && row.actualOut !== '-');
      const isEarlyOut =
        !isLeave &&
        !isAbsent &&
        !isNoClockOut &&
        Boolean(row.isEarlyOut || row.remark === 'Early Out');

      const minuteInVal = toFiniteNumber(row.minuteIn, 0);
      const minuteOutVal = toFiniteNumber(row.minuteOut, 0);
      const workingMinVal = toFiniteNumber(row.actualWorkingMinute, 0);
      const scheduleMinVal = toFiniteNumber(row.shiftScheduleMinute, 0);
      const earlyOutMinVal =
        isLeave || isAbsent || isNoClockOut ? 0 : toFiniteNumber(row.earlyOutMinutes, 0);
      const otMinVal = toFiniteNumber(row.overtimeMinutes, 0);
      const otHourVal = toFiniteNumber(row.overtimeHours, 0);

      const showMinuteIn = !isLeave && !isAbsent && !isNoClockIn && hasActualIn;
      const showMinuteOut = !isLeave && !isAbsent && !isNoClockOut && hasActualOut;
      const showWorkingMin = !isLeave && !isAbsent;

      // Update summary counters matching Excel formulas
      if (isAbsent) summary.absent += 1;
      if (isLeave) summary.leave += 1;
      if (showMinuteIn) {
        if (minuteInVal > 0) summary.late += 1;
        else summary.onTime += 1;
      }
      if (isEarlyOut) summary.earlyOut += 1;
      if (showWorkingMin) summary.totalWorkingMinutes += workingMinVal;
      summary.totalScheduleMinutes += scheduleMinVal;
      summary.totalEarlyOutMinutes += earlyOutMinVal;
      summary.totalOvertimeMinutes += otMinVal;
      summary.totalOvertimeHours += otHourVal;

      const parsedDate = parseIsoDateToUtc(row.date);
      const actualInText = hasActualIn
        ? String(row.actualIn)
        : isAbsent || isNoClockIn
          ? 'No Clock In'
          : '-';
      const actualOutText = hasActualOut
        ? String(row.actualOut)
        : isAbsent || isNoClockOut
          ? 'No Clock Out'
          : '-';
      const otReasonText = row.overtimeReason && row.overtimeReason !== '-' ? String(row.overtimeReason) : '-';

      const values = [
        idx + 1,
        row.employeeNo || '-',
        row.employeeName || '-',
        parsedDate || row.date || '-',
        row.position || '-',
        row.shiftName || '-',
        row.shiftIn || '-',
        row.shiftOut || '-',
        actualInText,
        actualOutText,
        showMinuteIn ? minuteInVal : '-',
        showMinuteOut ? minuteOutVal : '-',
        showWorkingMin ? workingMinVal : '-',
        scheduleMinVal,
        row.remark || '-',
        earlyOutMinVal > 0 ? earlyOutMinVal : 0,
        isEarlyOut ? 'Ya' : 'Tidak',
        otReasonText,
        row.overtimeStart || '-',
        row.overtimeEnd || '-',
        otMinVal,
        otHourVal,
      ];

      // Dynamic row height for wrapped Overtime Reason
      const reasonLines = otReasonText.split('\n').reduce(
        (acc, line) => acc + Math.max(1, Math.ceil(line.length / 26)),
        0
      );
      ws.getRow(rNum).height = Math.max(21, Math.min(72, reasonLines * 14 + 7));

      values.forEach((val, cIdx) => {
        const col = cIdx + 1;
        const cell = ws.getCell(rNum, col);
        cell.value = val;
        cell.border = THIN_BORDER;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.bodyText } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };

        if (col === 4 && parsedDate) {
          trackWidth(col, '2026-12-22');
        } else {
          trackWidth(col, val);
        }

        // Column-specific formatting & colors
        switch (col) {
          case 1: // No.
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.mutedText } };
            cell.numFmt = '0';
            break;
          case 2: // Employee No.
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
            break;
          case 3: // Employee Name
            cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bodyText } };
            break;
          case 4: // Date
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            if (parsedDate) cell.numFmt = 'yyyy-mm-dd';
            break;
          case 7: // Shift In
          case 8: // Shift Out
          case 19: // OT Start
          case 20: // OT End
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' } };
            break;
          case 9: // Actual In
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            if (hasActualIn) {
              cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bodyText } };
            } else if (isAbsent || isNoClockIn) {
              cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.roseText } };
            } else {
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.subtleText } };
            }
            break;
          case 10: // Actual Out
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            if (hasActualOut) {
              cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bodyText } };
            } else if (isAbsent || isNoClockOut) {
              cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: COLORS.roseText } };
            } else {
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.subtleText } };
            }
            break;
          case 11: // Minute In
            if (showMinuteIn) {
              cell.alignment = { vertical: 'middle', horizontal: 'right' };
              cell.numFmt = '+#,##0;-#,##0;0';
              cell.font = {
                name: 'Calibri',
                size: 10,
                bold: minuteInVal > 0,
                color: { argb: minuteInVal > 0 ? COLORS.amberText : COLORS.emeraldText },
              };
            } else {
              cell.alignment = { vertical: 'middle', horizontal: 'center' };
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.subtleText } };
            }
            break;
          case 12: // Minute Out
            if (showMinuteOut) {
              cell.alignment = { vertical: 'middle', horizontal: 'right' };
              cell.numFmt = '+#,##0;-#,##0;0';
              cell.font = {
                name: 'Calibri',
                size: 10,
                bold: minuteOutVal < 0,
                color: { argb: minuteOutVal < 0 ? COLORS.roseText : 'FF334155' },
              };
            } else {
              cell.alignment = { vertical: 'middle', horizontal: 'center' };
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.subtleText } };
            }
            break;
          case 13: // Actual Working Minute
            if (showWorkingMin) {
              cell.alignment = { vertical: 'middle', horizontal: 'right' };
              cell.numFmt = '#,##0';
            } else {
              cell.alignment = { vertical: 'middle', horizontal: 'center' };
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.subtleText } };
            }
            break;
          case 14: // Shift Schedule Minute
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
            cell.numFmt = '#,##0';
            cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.mutedText } };
            break;
          case 15: { // Remark
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            const pill = getRemarkStyle(row.remark);
            if (pill) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pill.bg } };
              cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: pill.fg } };
            } else {
              cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: COLORS.bodyText } };
            }
            break;
          }
          case 16: // Early Out (Minute)
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
            cell.numFmt = '#,##0';
            cell.font = {
              name: 'Calibri',
              size: 10,
              bold: earlyOutMinVal > 0,
              color: { argb: earlyOutMinVal > 0 ? COLORS.roseText : COLORS.subtleText },
            };
            break;
          case 17: // Potongan Early Out
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            if (isEarlyOut) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E6' } };
              cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF9F1239' } };
            } else {
              cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.mutedText } };
            }
            break;
          case 18: // Overtime Reason
            cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
            cell.font = {
              name: 'Calibri',
              size: 10,
              color: { argb: otReasonText === '-' ? COLORS.subtleText : 'FF334155' },
            };
            break;
          case 21: // Overtime Minute(s)
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
            cell.numFmt = '#,##0';
            cell.font = {
              name: 'Calibri',
              size: 10,
              bold: otMinVal > 0,
              color: { argb: otMinVal > 0 ? COLORS.otText : COLORS.subtleText },
            };
            break;
          case 22: // Overtime Hour(s)
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
            cell.numFmt = '0.00';
            cell.font = {
              name: 'Calibri',
              size: 10,
              bold: otHourVal > 0,
              color: { argb: otHourVal > 0 ? COLORS.otText : COLORS.subtleText },
            };
            break;
          default:
            break;
        }
      });
    });

    const lastDataRow = dataStartRow + safeRecords.length - 1;
    const totalRow = lastDataRow + 1;
    ws.getRow(totalRow).height = 24;

    // Style entire total row first
    styleRange(ws, totalRow, 1, TOTAL_COLS, {
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.totalBg } },
      border: TOTAL_BORDER,
      font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.brandDark } },
      alignment: { vertical: 'middle', horizontal: 'center' },
    });

    ws.mergeCells(totalRow, 1, totalRow, 10);
    ws.getCell(totalRow, 1).value = 'TOTAL / RINGKASAN';
    ws.getCell(totalRow, 1).alignment = { vertical: 'middle', horizontal: 'right' };

    ws.getCell(totalRow, 11).value = '-';
    ws.getCell(totalRow, 12).value = '-';

    const totalWorkCell = ws.getCell(totalRow, 13);
    totalWorkCell.value = {
      formula: `SUM(M${dataStartRow}:M${lastDataRow})`,
      result: summary.totalWorkingMinutes,
    };
    totalWorkCell.numFmt = '#,##0';
    totalWorkCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const totalSchedCell = ws.getCell(totalRow, 14);
    totalSchedCell.value = {
      formula: `SUM(N${dataStartRow}:N${lastDataRow})`,
      result: summary.totalScheduleMinutes,
    };
    totalSchedCell.numFmt = '#,##0';
    totalSchedCell.alignment = { vertical: 'middle', horizontal: 'right' };

    ws.getCell(totalRow, 15).value = `${summary.total} log`;

    const totalEarlyMinCell = ws.getCell(totalRow, 16);
    totalEarlyMinCell.value = {
      formula: `SUM(P${dataStartRow}:P${lastDataRow})`,
      result: summary.totalEarlyOutMinutes,
    };
    totalEarlyMinCell.numFmt = '#,##0';
    totalEarlyMinCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const totalEarlyDaysCell = ws.getCell(totalRow, 17);
    totalEarlyDaysCell.value = {
      formula: `COUNTIF(Q${dataStartRow}:Q${lastDataRow},"Ya")`,
      result: summary.earlyOut,
    };
    totalEarlyDaysCell.numFmt = '0" hari"';

    ws.mergeCells(totalRow, 18, totalRow, 20);
    ws.getCell(totalRow, 18).value = 'Total Lembur';
    ws.getCell(totalRow, 18).alignment = { vertical: 'middle', horizontal: 'right' };

    const totalOtMinCell = ws.getCell(totalRow, 21);
    totalOtMinCell.value = {
      formula: `SUM(U${dataStartRow}:U${lastDataRow})`,
      result: summary.totalOvertimeMinutes,
    };
    totalOtMinCell.numFmt = '#,##0';
    totalOtMinCell.alignment = { vertical: 'middle', horizontal: 'right' };

    const totalOtHrsCell = ws.getCell(totalRow, 22);
    totalOtHrsCell.value = {
      formula: `SUM(V${dataStartRow}:V${lastDataRow})`,
      result: Number(summary.totalOvertimeHours.toFixed(2)),
    };
    totalOtHrsCell.numFmt = '0.00';
    totalOtHrsCell.alignment = { vertical: 'middle', horizontal: 'right' };

    // Footnote row
    const noteRow = totalRow + 1;
    ws.mergeCells(noteRow, 1, noteRow, TOTAL_COLS);
    ws.getCell(noteRow, 1).value =
      'Catatan: Total Minute In/Out tidak dijumlahkan langsung; lihat ringkasan jumlah kejadian Late dan Early Out pada panel di atas.';
    ws.getRow(noteRow).height = 18;
    ws.getCell(noteRow, 1).font = {
      name: 'Calibri',
      size: 9,
      italic: true,
      color: { argb: COLORS.mutedText },
    };
    ws.getCell(noteRow, 1).alignment = { vertical: 'middle', horizontal: 'left' };

    // AutoFilter (ends at lastDataRow so sorting never moves the TOTAL row)
    ws.autoFilter = {
      from: { row: headerRowNum, column: 1 },
      to: { row: lastDataRow, column: TOTAL_COLS },
    };
  }

  // Populate 7-Block KPI Summary Strip above the table
  const hasRows = safeRecords.length > 0;
  const lastRowRef = hasRows ? dataStartRow + safeRecords.length - 1 : dataStartRow;
  const roundedOtHours = Number(summary.totalOvertimeHours.toFixed(2));

  const kpiCards = [
    {
      range: [1, 3],
      label: 'Total Records',
      bg: 'FFF1F5F9',
      accent: 'FF1E293B',
      labelFg: 'FF475569',
      valFg: 'FF0F172A',
      numFmt: '#,##0',
      value: hasRows
        ? { formula: `COUNTA(A${dataStartRow}:A${lastRowRef})`, result: summary.total }
        : 0,
    },
    {
      range: [4, 6],
      label: 'On Time',
      bg: 'FFECFDF5',
      accent: 'FF10B981',
      labelFg: 'FF047857',
      valFg: 'FF065F46',
      numFmt: '#,##0',
      value: hasRows
        ? {
            formula: `COUNTIFS(O${dataStartRow}:O${lastRowRef},"<>Absent",O${dataStartRow}:O${lastRowRef},"<>Izin",O${dataStartRow}:O${lastRowRef},"<>Sakit",O${dataStartRow}:O${lastRowRef},"<>Cuti",K${dataStartRow}:K${lastRowRef},"<=0")`,
            result: summary.onTime,
          }
        : 0,
    },
    {
      range: [7, 9],
      label: 'Late',
      bg: 'FFFFFBEB',
      accent: 'FFF59E0B',
      labelFg: 'FFB45309',
      valFg: 'FF92400E',
      numFmt: '#,##0',
      value: hasRows
        ? {
            formula: `COUNTIFS(O${dataStartRow}:O${lastRowRef},"<>Absent",O${dataStartRow}:O${lastRowRef},"<>Izin",O${dataStartRow}:O${lastRowRef},"<>Sakit",O${dataStartRow}:O${lastRowRef},"<>Cuti",K${dataStartRow}:K${lastRowRef},">0")`,
            result: summary.late,
          }
        : 0,
    },
    {
      range: [10, 12],
      label: 'Early Out',
      bg: 'FFFFF1F2',
      accent: 'FFF43F5E',
      labelFg: 'FFBE123C',
      valFg: 'FF9F1239',
      numFmt: '#,##0',
      value: hasRows
        ? { formula: `COUNTIF(Q${dataStartRow}:Q${lastRowRef},"Ya")`, result: summary.earlyOut }
        : 0,
    },
    {
      range: [13, 15],
      label: 'Absent',
      bg: 'FFFEF2F2',
      accent: 'FFEF4444',
      labelFg: 'FFB91C1C',
      valFg: 'FF991B1B',
      numFmt: '#,##0',
      value: hasRows
        ? { formula: `COUNTIF(O${dataStartRow}:O${lastRowRef},"Absent")`, result: summary.absent }
        : 0,
    },
    {
      range: [16, 18],
      label: 'Izin / Sakit / Cuti',
      bg: 'FFF0F9FF',
      accent: 'FF0EA5E9',
      labelFg: 'FF0369A1',
      valFg: 'FF075985',
      numFmt: '#,##0',
      value: hasRows
        ? {
            formula: `COUNTIF(O${dataStartRow}:O${lastRowRef},"Izin")+COUNTIF(O${dataStartRow}:O${lastRowRef},"Sakit")+COUNTIF(O${dataStartRow}:O${lastRowRef},"Cuti")`,
            result: summary.leave,
          }
        : 0,
    },
    {
      range: [19, 22],
      label: 'Approved Overtime (Jam)',
      bg: 'FFEEF2FF',
      accent: 'FF4F46E5',
      labelFg: 'FF4338CA',
      valFg: 'FF3730A3',
      numFmt: '0.00',
      value: hasRows
        ? { formula: `SUM(V${dataStartRow}:V${lastRowRef})`, result: roundedOtHours }
        : 0,
    },
  ];

  kpiCards.forEach((card) => {
    const [sc, ec] = card.range;
    ws.mergeCells(kpiLabelRow, sc, kpiLabelRow, ec);
    ws.getCell(kpiLabelRow, sc).value = card.label;
    styleRange(ws, kpiLabelRow, sc, ec, {
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: card.bg } },
      font: { name: 'Calibri', size: 9, bold: true, color: { argb: card.labelFg } },
      alignment: { vertical: 'middle', horizontal: 'center' },
      border: {
        top: { style: 'medium', color: { argb: card.accent } },
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
      },
    });

    ws.mergeCells(kpiValueRow, sc, kpiValueRow, ec);
    ws.getCell(kpiValueRow, sc).value = card.value;
    styleRange(ws, kpiValueRow, sc, ec, {
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: card.bg } },
      font: { name: 'Calibri', size: 13, bold: true, color: { argb: card.valFg } },
      alignment: { vertical: 'middle', horizontal: 'center' },
      numFmt: card.numFmt,
      border: {
        left: { style: 'thin', color: { argb: COLORS.border } },
        right: { style: 'thin', color: { argb: COLORS.border } },
        bottom: { style: 'thin', color: { argb: COLORS.border } },
      },
    });
  });

  // Apply final column widths
  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  // Freeze panes: header stays fixed; global report also freezes No., Employee No., Employee Name
  ws.views = [
    {
      state: 'frozen',
      xSplit: employee ? 0 : 3,
      ySplit: headerRowNum,
      showGridLines: true,
    },
  ];

  // Landscape A4 print setup with repeating table header
  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.45,
      bottom: 0.45,
      header: 0.2,
      footer: 0.2,
    },
    printTitlesRow: `${headerRowNum}:${headerRowNum}`,
  };

  // Generate & download .xlsx
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: EXCEL_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = normalizeXlsxFilename(filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}