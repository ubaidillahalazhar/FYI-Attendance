// Same origin: the SPA is served by Laravel, so the API is just /api.
const API_BASE_URL = '/api';
export const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') === 'true';

const TOKEN_KEY = 'geoattend_token';
const getToken = () => localStorage.getItem(TOKEN_KEY);

function normalizeShiftIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  return ids.map(Number);
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const { headers: customHeaders = {}, body, ...restOptions } = options;
  const isFormData = body instanceof FormData;

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...restOptions,
    body,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...customHeaders,
    },
  });

  if (response.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event('auth:logout'));
  }

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const message = errData?.message
      ? errData.message
      : `API Error (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    error.errors = errData?.errors ?? null;
    throw error;
  }

  if (response.status === 204) return null;
  return response.json();
}

export const authApi = {
  async login(email, password) {
    const res = await request('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem(TOKEN_KEY, res.token);
    return res;
  },

  async logout() {
    try {
      await request('/logout', { method: 'POST' });
    } finally {
      localStorage.removeItem(TOKEN_KEY);
    }
  },

  me: () => request('/me'),
  hasToken: () => Boolean(getToken()),
};

export const employeeApi = {
  list: () => request('/employees'),
};

export const shiftApi = {
  list: () => request('/shifts'),
};

export const overtimeApi = {
  list: () => request('/overtime-requests'),
  mine: () => request('/me/overtime-requests'),
  updateStatus: (id, payload) => {
    const body =
      typeof payload === 'string'
        ? { status: payload, admin_note: null }
        : {
            status: payload?.status,
            admin_note: payload?.admin_note ? payload.admin_note : null,
          };

    return request(`/overtime-requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
};

export const leaveApi = {
  list: ({ employeeId = '', status = '', leaveType = '', month = '', search = '' } = {}) => {
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (status) params.append('status', status);
    if (leaveType) params.append('leave_type', leaveType);
    if (month) params.append('month', month);
    if (search) params.append('search', search);
    const qs = params.toString();
    return request(`/leave-requests${qs ? `?${qs}` : ''}`);
  },

  mine: () => request('/me/leave-requests'),

  submit: (formData) =>
    request('/leave-requests', {
      method: 'POST',
      body: formData,
    }),

  updateStatus: (id, { status, admin_note = null }) =>
    request(`/leave-requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, admin_note }),
    }),

  async fetchAttachmentBlob(id, { download = false } = {}) {
    const token = getToken();
    const query = download ? '?download=1' : '';
    const response = await fetch(`${API_BASE_URL}/leave-requests/${id}/attachment${query}`, {
      headers: {
        Accept: '*/*',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('auth:logout'));
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const message = errData?.message
        ? errData.message
        : `Gagal memuat lampiran (${response.status})`;
      throw new Error(message);
    }

    const blob = await response.blob();
    const headerType = response.headers.get('Content-Type');
    const contentType = headerType ? headerType : (blob.type ? blob.type : '');

    return { blob, contentType };
  },
};

export const attendanceApi = {
  async fetchAdminReport({
    search = '',
    startDate = '',
    endDate = '',
    month = '',
    date = '',
  } = {}) {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (month) params.append('month', month);
    if (date) params.append('date', date);
    const qs = params.toString();
    return request(`/admin/attendance-report${qs ? `?${qs}` : ''}`);
  },

  fetchMyHistory: () => request('/me/attendance'),

  async fetchEmployeeMonthlyHistory(employeeId, month = '') {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    return request(`/employees/${employeeId}/attendance${query}`);
  },

  async adjustAttendance({
    employeeId,
    date,
    actualIn = null,
    actualOut = null,
    reason,
    confirmOverrideLeave = false,
  }) {
    return request('/admin/attendances/adjust', {
      method: 'POST',
      body: JSON.stringify({
        employee_id: employeeId,
        date,
        actual_in: actualIn || null,
        actual_out: actualOut || null,
        reason,
        confirm_override_leave: Boolean(confirmOverrideLeave),
      }),
    });
  },

  async updateAttendance(
    attendanceId,
    { actualIn = null, actualOut = null, reason, confirmOverrideLeave = false }
  ) {
    return request(`/admin/attendances/${attendanceId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        actual_in: actualIn || null,
        actual_out: actualOut || null,
        reason,
        confirm_override_leave: Boolean(confirmOverrideLeave),
      }),
    });
  },

  fetchAdjustments: (attendanceId) =>
    request(`/admin/attendances/${attendanceId}/adjustments`),

  deleteAttendance: (attendanceId, { reason }) =>
    request(`/admin/attendances/${attendanceId}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  async clockIn({ latitude, longitude }) {
    return request('/attendance/clock-in', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    });
  },

  async clockOut({ latitude, longitude }) {
    return request('/attendance/clock-out', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    });
  },

  async submitOvertimeRequest({ overtimeDate, startTime, endTime, reason }) {
    return request('/overtime-requests', {
      method: 'POST',
      body: JSON.stringify({
        overtime_date: overtimeDate,
        start_time: startTime,
        end_time: endTime,
        reason,
      }),
    });
  },
};

export const geofenceApi = {
  list: ({ group = '', activeOnly = false } = {}) => {
    const params = new URLSearchParams();
    if (group) params.append('group', group);
    if (activeOnly) params.append('active_only', '1');
    const qs = params.toString();
    return request(`/geofence-zones${qs ? `?${qs}` : ''}`);
  },

  mine: () => request('/me/geofence-zones'),

  create: (payload) =>
    request('/geofence-zones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id, payload) =>
    request(`/geofence-zones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const accountApi = {
  list: () => request('/accounts'),

  create: ({
    employeeId,
    employeeName,
    email,
    password,
    role,
    employmentType,
    department,
    shiftId,
    shiftIds,
    ramadhanShiftId,
    ramadhanShiftIds,
  }) =>
    request('/accounts', {
      method: 'POST',
      body: JSON.stringify({
        employee_id: employeeId ? employeeId : null,
        employee_name: employeeName,
        email,
        password,
        role,
        employment_type: employmentType ? employmentType : null,
        department: department ? department : null,
        shift_id: shiftId ? shiftId : null,
        shift_ids: normalizeShiftIds(shiftIds),
        ramadhan_shift_id: ramadhanShiftId ? ramadhanShiftId : null,
        ramadhan_shift_ids: normalizeShiftIds(ramadhanShiftIds),
      }),
    }),

  update: (
    id,
    {
      employeeId,
      employeeName,
      email,
      password,
      role,
      employmentType,
      department,
      shiftId,
      shiftIds,
      ramadhanShiftId,
      ramadhanShiftIds,
    }
  ) =>
    request(`/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        employee_id: employeeId ? employeeId : null,
        employee_name: employeeName,
        email,
        password: password ? password : null,
        role,
        ...(employmentType !== undefined
          ? { employment_type: employmentType ? employmentType : null }
          : {}),
        ...(department !== undefined
          ? { department: department ? department : null }
          : {}),
        ...(shiftId !== undefined
          ? { shift_id: shiftId ? shiftId : null }
          : {}),
        ...(shiftIds !== undefined
          ? { shift_ids: normalizeShiftIds(shiftIds) }
          : {}),
        ...(ramadhanShiftId !== undefined
          ? { ramadhan_shift_id: ramadhanShiftId ? ramadhanShiftId : null }
          : {}),
        ...(ramadhanShiftIds !== undefined
          ? { ramadhan_shift_ids: normalizeShiftIds(ramadhanShiftIds) }
          : {}),
      }),
    }),

  remove: (id) =>
    request(`/accounts/${id}`, {
      method: 'DELETE',
    }),
};