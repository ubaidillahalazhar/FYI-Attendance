/**
 * Convert HH:mm string to total minutes since midnight.
 */
export function timeToMinutes(timeStr) {
  if (!timeStr || timeStr === '-' || !timeStr.includes(':')) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Format Date object to HH:mm
 */
export function formatTimeHHMM(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Format Date object to YYYY-MM-DD (local time)
 */
export function formatDateISO(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Calculate attendance metrics (aligned with backend AttendanceCalculatorService)
 */
export function calculateAttendanceMetrics({
  shiftIn,
  shiftOut,
  actualIn,
  actualOut,
  shiftScheduleMinute = 540,
  overtimeMinutes = 0,
  isNoClockIn = false,
  isNoClockOut = false,
}) {
  const sIn = timeToMinutes(shiftIn);
  const sOut = timeToMinutes(shiftOut);
  const aIn = timeToMinutes(actualIn);
  const aOut = timeToMinutes(actualOut);

  const isOvernight = sIn !== null && sOut !== null && sOut <= sIn;
  const adjSOut = isOvernight ? sOut + 1440 : sOut;
  let adjAIn = aIn;
  let adjAOut = aOut;

  if (isOvernight) {
    if (adjAIn !== null && sOut !== null && adjAIn < sOut) {
      adjAIn += 1440;
    }
    if (adjAOut !== null && adjAOut < (adjAIn ?? sIn ?? 0)) {
      adjAOut += 1440;
    }
  }

  const hasIn = adjAIn !== null;
  const hasOut = adjAOut !== null;
  const flagNoClockIn = !hasIn && Boolean(isNoClockIn);
  const flagNoClockOut = !hasOut && Boolean(isNoClockOut);

  const minuteIn = hasIn && sIn !== null ? adjAIn - sIn : 0;

  let isEarlyOut = false;
  let earlyOutMinutes = 0;
  let minuteOut = 0;

  if (hasOut && adjSOut !== null) {
    if (adjAOut < adjSOut) {
      isEarlyOut = true;
      earlyOutMinutes = adjSOut - adjAOut;
      minuteOut = -earlyOutMinutes;
    } else {
      minuteOut = adjAOut - adjSOut;
    }
  }

  const actualWorkingMinute = hasIn && hasOut ? Math.max(0, adjAOut - adjAIn) : 0;

  let remark = 'Present';
  if (!hasIn && !hasOut) {
    remark = 'Absent';
  } else if (!hasIn && hasOut) {
    remark = 'No Clock In';
  } else if (minuteIn > 0 && overtimeMinutes > 0) {
    remark = 'Late & Overtime';
  } else if (minuteIn > 0) {
    remark = 'Late';
  } else if (overtimeMinutes > 0) {
    remark = 'Overtime';
  } else if (isEarlyOut) {
    remark = 'Early Out';
  } else if (!hasOut) {
    remark = flagNoClockOut ? 'No Clock Out' : 'Working';
  }

  return {
    minuteIn,
    minuteOut,
    actualWorkingMinute,
    shiftScheduleMinute,
    isEarlyOut,
    earlyOutMinutes,
    isNoClockIn: flagNoClockIn,
    isNoClockOut: flagNoClockOut,
    remark,
  };
}

/**
 * Calculate overtime duration in minutes and hours from HH:mm inputs
 */
export function calculateOvertimeDuration(startTime, endTime) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start === null || end === null || end <= start) {
    return { minutes: 0, hours: 0 };
  }
  const minutes = end - start;
  const hours = Number((minutes / 60).toFixed(2));
  return { minutes, hours };
}