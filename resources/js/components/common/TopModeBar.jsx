import React from 'react';
import { Smartphone, LayoutDashboard, Database, LogOut } from 'lucide-react';
import { USE_MOCK } from '../../services/api';
import { OFFICE_COORDS } from '../../utils/geofenceUtils';

export default function TopModeBar({ mode, setMode, user, onLogout }) {
  return (
    <header className="sticky top-0 z-40 border-b border-brand-950 bg-gradient-to-r from-brand-900 via-brand-900 to-accent-800 text-white shadow-sm">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm">
            <img
              src="/images/logo_yahata.jpeg"
              alt="Logo PT Yahata Fastener Indonesia"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight sm:text-base">
              Absensi <span className="text-accent-400">PKL &amp; Outsourcing</span>
            </h1>
            <p className="hidden text-xs text-slate-300 sm:block">{OFFICE_COORDS.name}</p>
          </div>
        </div>

        {user ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block text-slate-100">{user.name}</span>
              <span className="block text-xs text-slate-400">
                {user.role === 'hr' ? 'HR Administrator' : user.employee?.employmentType || 'Peserta'}
              </span>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-1.5 rounded-md bg-accent-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-600 sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center rounded-lg bg-brand-950/70 p-1 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setMode('employee')}
              className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                mode === 'employee'
                  ? 'bg-accent-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              <span>Employee Mode</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('admin')}
              className={`flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
                mode === 'admin'
                  ? 'bg-accent-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Admin Mode</span>
            </button>
          </div>
        )}

        {/* Data Source Indicator: only meaningful in demo mode */}
        {USE_MOCK && (
          <div className="hidden items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs text-slate-300 ring-1 ring-white/10 lg:flex">
            <Database className="h-3.5 w-3.5 text-accent-400" />
            <span>Demo Mode (Mock State)</span>
          </div>
        )}
      </div>
    </header>
  );
}
