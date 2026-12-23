import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarOff,
  Clock,
  MapPin,
  ShieldCheck,
  Settings,
} from 'lucide-react';
import { OFFICE_COORDS } from '../../utils/geofenceUtils';

// ponytail: no "Payroll Exports" page; Report's month filter + Export to Excel covers it.
export const HR_NAV_ITEMS = [
  { id: 'report', label: 'Attendance Report', icon: CalendarCheck },
  { id: 'employees', label: 'Peserta Directory', icon: Users },
  { id: 'overtime', label: 'Overtime Approvals', icon: Clock },
  { id: 'leaves', label: 'Leave Approvals', icon: CalendarOff },
  { id: 'geofence', label: 'Geofence Zonenenak', icon: MapPin },
];

export const ACCOUNT_NAV_ITEMS = [
  { id: 'accounts', label: 'Account Settings', icon: Settings },
];

export const NAV_ITEMS = [...HR_NAV_ITEMS, ...ACCOUNT_NAV_ITEMS];

export default function AdminSidebar({
  page,
  onNavigate,
  totalEmployees,
  totalRecords,
  pendingLeaves = 0,
  geofenceZones = null,
}) {
  const badgeCount = (id) => (id === 'leaves' ? pendingLeaves : 0);

  const hasLoadedZones = Array.isArray(geofenceZones);
  const activeZones = hasLoadedZones
    ? geofenceZones.filter((z) => Boolean(z?.is_active))
    : [];
  const officeZones = activeZones.filter((z) => z.zone_group === 'office');
  const driverZones = activeZones.filter((z) => z.zone_group === 'driver');
  const officeRadiusText =
    officeZones.length === 1
      ? `${officeZones[0].radius_meters} m`
      : officeZones.length > 1
        ? `${officeZones.length} zona`
        : 'Nonaktif';
  const uniqueDriverRadii = new Set(driverZones.map((z) => Number(z.radius_meters)));
  const driverSummaryText =
    driverZones.length > 0
      ? uniqueDriverRadii.size === 1
        ? `${driverZones.length} basecamp (${driverZones[0].radius_meters} m)`
        : `${driverZones.length} basecamp`
      : 'Belum ada';

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const active = item.id === page;
    const count = badgeCount(item.id);
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`relative flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors duration-200 ${
          active
            ? 'bg-brand-900 text-white shadow-sm'
            : 'text-slate-600 hover:bg-accent-50 hover:text-brand-900'
        }`}
      >
        {active && (
          <span className="absolute inset-y-2 left-0 w-1 rounded-r bg-accent-400" aria-hidden="true" />
        )}
        <Icon
          className={`h-4 w-4 shrink-0 ${active ? 'text-accent-400' : 'text-slate-400'}`}
          aria-hidden="true"
        />
        <span className="flex-1 text-left">{item.label}</span>
        {count > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
              active ? 'bg-amber-400 text-brand-900' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* < lg: horizontal tabs so navigation never disappears */}
      <nav
        aria-label="Admin sections"
        className="custom-scrollbar sticky top-[61px] z-30 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === page;
          const count = badgeCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-200 ${
                active ? 'bg-brand-900 text-white' : 'text-slate-600 hover:bg-accent-50'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                    active ? 'bg-amber-400 text-brand-900' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-[61px] lg:flex lg:h-[calc(100vh-61px)] lg:flex-col">
        <div className="flex-1 overflow-y-auto p-5">
          {/* Group 1: HR Administration */}
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <LayoutDashboard className="h-3.5 w-3.5 text-accent-600" aria-hidden="true" />
            <span>HR Administration</span>
          </div>

          <nav aria-label="HR sections" className="mt-4 space-y-1">
            {HR_NAV_ITEMS.map(renderNavButton)}
          </nav>

          {/* Group 2: Administration Account */}
          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-600" aria-hidden="true" />
              <span>Administration Account</span>
            </div>

            <nav aria-label="Account administration" className="mt-4 space-y-1">
              {ACCOUNT_NAV_ITEMS.map(renderNavButton)}
            </nav>
          </div>
        </div>

        <div className="mt-auto border-t border-slate-200 p-5">
          <div className="rounded-xl bg-brand-50 p-3.5">
            <p className="text-xs font-semibold text-brand-900">Active Geofence Policy</p>
            {hasLoadedZones ? (
              <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                <p>
                  Kantor:{' '}
                  <span className="font-semibold text-accent-700">{officeRadiusText}</span>
                </p>
                <p>
                  Driver:{' '}
                  <span className="font-semibold text-accent-700">{driverSummaryText}</span>
                </p>
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-600">
                Office Radius:{' '}
                <span className="font-semibold text-accent-700">
                  {OFFICE_COORDS.radiusMeters} meters
                </span>
              </p>
            )}
            <div className="mt-3 flex items-center justify-between border-t border-brand-100 pt-2.5 text-xs text-slate-600">
              <span>{totalEmployees} Peserta</span>
              <span>{totalRecords} Logs</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
