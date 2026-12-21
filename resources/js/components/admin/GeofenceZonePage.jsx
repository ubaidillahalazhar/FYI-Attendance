import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Building2,
  Car,
  ExternalLink,
  RefreshCw,
  Plus,
  Pencil,
  X,
  Loader2,
  Power,
  AlertTriangle,
} from 'lucide-react';
import { geofenceApi, USE_MOCK } from '../../services/api';
import { getGoogleMapsUrl } from '../../utils/geofenceUtils';

const formatCoord = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? '-');
  return num.toFixed(7).replace(/0+$/, '').replace(/\.$/, '');
};

const EMPTY_FORM = {
  name: '',
  code: '',
  zone_group: 'driver',
  address: '',
  latitude: '',
  longitude: '',
  radius_meters: '150',
  is_active: true,
};

export default function GeofenceZonePage({
  zones = null,
  onRefresh,
  onShowToast,
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const isLoading = zones === null;
  const zoneList = useMemo(() => (Array.isArray(zones) ? zones : []), [zones]);
  const officeZones = useMemo(
    () => zoneList.filter((z) => z.zone_group === 'office'),
    [zoneList]
  );
  const driverZones = useMemo(
    () => zoneList.filter((z) => z.zone_group === 'driver'),
    [zoneList]
  );
  const otherZones = useMemo(
    () => zoneList.filter((z) => z.zone_group !== 'office' && z.zone_group !== 'driver'),
    [zoneList]
  );
  const activeCount = useMemo(
    () => zoneList.filter((z) => Boolean(z.is_active)).length,
    [zoneList]
  );

  const notify = (msg, tone = 'info') => {
    if (typeof onShowToast === 'function') onShowToast(msg, tone);
  };

  const handleRefresh = async () => {
    if (typeof onRefresh !== 'function') return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const openCreateModal = (defaultGroup = 'driver') => {
    setEditingZone(null);
    setForm({
      ...EMPTY_FORM,
      zone_group: defaultGroup,
      radius_meters: defaultGroup === 'office' ? '100' : '150',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (zone) => {
    setEditingZone(zone);
    setForm({
      name: zone.name ?? '',
      code: zone.code ?? '',
      zone_group: zone.zone_group === 'office' ? 'office' : 'driver',
      address: zone.address ?? '',
      latitude:
        zone.latitude !== undefined && zone.latitude !== null ? String(zone.latitude) : '',
      longitude:
        zone.longitude !== undefined && zone.longitude !== null ? String(zone.longitude) : '',
      radius_meters:
        zone.radius_meters !== undefined && zone.radius_meters !== null
          ? String(zone.radius_meters)
          : '100',
      is_active: Boolean(zone.is_active),
    });
    setFormError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingZone(null);
    setFormError('');
  };

  const handleToggleActive = async (zone) => {
    if (USE_MOCK) return;
    setTogglingId(zone.id);
    try {
      const nextActive = !zone.is_active;
      await geofenceApi.update(zone.id, { is_active: nextActive });
      if (typeof onRefresh === 'function') await onRefresh();
      notify(
        `Zona "${zone.name}" berhasil ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
        'success'
      );
    } catch (err) {
      notify(err?.message ? err.message : 'Gagal mengubah status zona.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (USE_MOCK) return;

    const name = form.name.trim();
    const code = form.code.trim();
    const address = form.address.trim();
    const lat = Number(String(form.latitude).trim().replace(',', '.'));
    const lng = Number(String(form.longitude).trim().replace(',', '.'));
    const radius = Math.round(Number(form.radius_meters));

    if (!name) {
      setFormError('Nama lokasi wajib diisi.');
      return;
    }
    if (code && !/^[a-z0-9-]+$/.test(code)) {
      setFormError('Kode hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      setFormError('Latitude harus berupa angka antara -90 sampai 90.');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      setFormError('Longitude harus berupa angka antara -180 sampai 180.');
      return;
    }
    if (!Number.isFinite(radius) || radius < 10 || radius > 10000) {
      setFormError('Radius harus di antara 10 sampai 10.000 meter.');
      return;
    }

    const payload = {
      name,
      address: address ? address : null,
      zone_group: form.zone_group,
      latitude: lat,
      longitude: lng,
      radius_meters: radius,
      is_active: Boolean(form.is_active),
    };
    if (code) payload.code = code;

    setSaving(true);
    setFormError('');
    try {
      if (editingZone) {
        await geofenceApi.update(editingZone.id, payload);
        notify(`Zona "${name}" berhasil diperbarui.`, 'success');
      } else {
        await geofenceApi.create(payload);
        notify(`Zona "${name}" berhasil ditambahkan.`, 'success');
      }
      if (typeof onRefresh === 'function') await onRefresh();
      setModalOpen(false);
      setEditingZone(null);
    } catch (err) {
      setFormError(err?.message ? err.message : 'Gagal menyimpan zona geofence.');
    } finally {
      setSaving(false);
    }
  };

  const renderZoneCard = (zone) => {
    const isOffice = zone.zone_group === 'office';
    const isActive = Boolean(zone.is_active);
    const mapsUrl = zone.google_maps_url
      ? zone.google_maps_url
      : getGoogleMapsUrl(zone.latitude, zone.longitude);
    const GroupIcon = isOffice ? Building2 : Car;
    const isToggling = togglingId === zone.id;

    return (
      <article
        key={zone.id ?? zone.code}
        className={`flex flex-col rounded-2xl border p-5 shadow-sm transition-colors duration-200 ${
          isActive
            ? 'border-slate-200 bg-white'
            : 'border-slate-200 bg-slate-50/80 opacity-85'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isOffice ? 'bg-brand-50 text-brand-800' : 'bg-lime-50 text-lime-700'
              }`}
            >
              <GroupIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold leading-snug text-brand-900">{zone.name}</h3>
              {zone.code && (
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  {zone.code}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                isActive
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                  : 'bg-slate-100 text-slate-600 ring-slate-500/20'
              }`}
            >
              {isActive ? 'Aktif' : 'Nonaktif'}
            </span>
            <span
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                isOffice
                  ? 'bg-sky-50 text-sky-700 ring-sky-600/20'
                  : 'bg-lime-50 text-lime-700 ring-lime-600/20'
              }`}
            >
              {isOffice ? 'Kantor' : 'Driver'}
            </span>
          </div>
        </div>

        {zone.address && (
          <p className="mt-3 text-xs leading-relaxed text-slate-600">{zone.address}</p>
        )}

        <dl className="mt-4 grid grid-cols-[96px_1fr] gap-y-2 border-t border-slate-100 pt-4 text-sm">
          <dt className="text-slate-500">Latitude</dt>
          <dd className="font-mono font-medium tabular-nums text-slate-800">
            {formatCoord(zone.latitude)}
          </dd>
          <dt className="text-slate-500">Longitude</dt>
          <dd className="font-mono font-medium tabular-nums text-slate-800">
            {formatCoord(zone.longitude)}
          </dd>
          <dt className="text-slate-500">Radius</dt>
          <dd className="font-mono font-semibold tabular-nums text-accent-700">
            {zone.radius_meters} m
          </dd>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {!USE_MOCK && (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(zone)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-accent-300 hover:bg-accent-50 hover:text-accent-800"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={isToggling}
                  onClick={() => handleToggleActive(zone)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isActive
                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  {isToggling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </>
            )}
          </div>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-accent-700 hover:text-accent-800 hover:underline"
          >
            Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-900">Geofence Zone</h1>
          <p className="mt-1 text-sm text-slate-600">
            Clock In/Out divalidasi berdasarkan lokasi aktif sesuai grup karyawan (Kantor atau
            Basecamp Driver).
          </p>
        </div>

        {!USE_MOCK && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('driver')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-900 px-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Zona
            </button>
          </div>
        )}
      </div>

      {USE_MOCK && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Mode demo aktif — perubahan zona dinonaktifkan dan data diambil dari fallback lokal.</span>
        </div>
      )}

      {/* Summary pills */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Zona Aktif</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-brand-900">
            {isLoading ? '—' : activeCount}
            {!isLoading && zoneList.length !== activeCount && (
              <span className="ml-1 text-xs font-normal text-slate-400">
                / {zoneList.length}
              </span>
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Lokasi Kantor</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700">
            {isLoading ? '—' : officeZones.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Basecamp Driver</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-lime-700">
            {isLoading ? '—' : driverZones.length}
          </p>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white py-12 text-sm text-slate-600 shadow-sm">
          <Loader2 className="h-5 w-5 animate-spin text-accent-600" aria-hidden="true" />
          Memuat daftar zona geofence…
        </div>
      ) : zoneList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <MapPin className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Belum ada data zona geofence
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Pastikan migrasi dan <code className="font-mono">GeofenceZoneSeeder</code> sudah
            dijalankan, lalu tekan Refresh atau tambahkan zona baru.
          </p>
          {!USE_MOCK && (
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Muat Ulang
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {officeZones.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand-800" aria-hidden="true" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  Lokasi Kantor (Non-Driver)
                </h2>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {officeZones.map(renderZoneCard)}
              </div>
            </section>
          )}

          {driverZones.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-lime-700" aria-hidden="true" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  Basecamp Driver
                </h2>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {driverZones.map(renderZoneCard)}
              </div>
            </section>
          )}

          {otherZones.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Zona Lainnya
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {otherZones.map(renderZoneCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal Tambah / Edit Zona */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="geofence-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="geofence-modal-title" className="text-lg font-bold text-brand-900">
                  {editingZone ? 'Edit Zona Geofence' : 'Tambah Zona Geofence'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Koordinat dan radius langsung berlaku untuk validasi Clock In/Out.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Tutup"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Lokasi <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Contoh: Orange County Lippo Cikarang"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Grup Zona <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.zone_group}
                    onChange={(e) => setForm((f) => ({ ...f, zone_group: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  >
                    <option value="office">Kantor (Non-Driver)</option>
                    <option value="driver">Basecamp Driver</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Kode (opsional)
                  </label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="Otomatis dari nama"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Alamat (opsional)
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Alamat lengkap lokasi"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Latitude <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.latitude}
                    onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                    placeholder="-6.3303161"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Longitude <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.longitude}
                    onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                    placeholder="107.1645954"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Radius (m) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={10000}
                    value={form.radius_meters}
                    onChange={(e) => setForm((f) => ({ ...f, radius_meters: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-accent-600 focus:ring-accent-500"
                />
                Zona aktif (dipakai untuk validasi absensi)
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {editingZone ? 'Simpan Perubahan' : 'Simpan Zona'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}