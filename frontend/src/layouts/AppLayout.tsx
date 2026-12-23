import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  CloudSun,
  Home,
  Info,
  MapPin,
  Menu,
  ShieldAlert,
  Thermometer,
  X,
  ArrowRight,
} from 'lucide-react';
import sidebarPromoImg from '../assets/sidebar-promo.jpg';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import { BrandLogo } from '../components/BrandLogo';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/plan', label: 'Plan a Route', icon: MapPin, end: false },
  { to: '/analysis', label: 'Route Analysis', icon: BarChart3, end: false },
  { to: '/weather', label: 'Weather Intelligence', icon: CloudSun, end: false },
  { to: '/about', label: 'About', icon: Info, end: false },
];

export function AppLayout() {
  const navigate = useNavigate();
  const { analysis, currentWeather, currentWeatherLabel, backendOnline } = useRouteAnalysis();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const warnings = analysis?.recommendation.safety_warnings ?? [];
  const limitations = analysis?.meta.limitations ?? [];
  const alertCount = warnings.length;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#080D18] border-r border-slate-800/80">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/60">
        <NavLink to="/" onClick={() => setMobileOpen(false)}>
          <BrandLogo />
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-emerald-500/12 text-white ring-1 ring-emerald-500/30'
                  : 'text-slate-400 hover:bg-slate-800/55 hover:text-slate-100'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />
                )}
                <Icon
                  className={`h-4.5 w-4.5 transition ${
                    isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Atmospheric Fleet Promo Card */}
      <div className="px-3 pb-4">
        <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0B1020]">
          <img
            src={sidebarPromoImg}
            alt="Class 8 freight truck driving at night"
            className="h-44 w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/45 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-3.5">
            <div className="text-sm font-semibold leading-snug text-white">
              Smarter Routes.
              <br />
              <span className="text-emerald-400">Safer Journeys.</span>
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-300/90">
              ETA-aligned weather & load risk intelligence.
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-800/70 bg-[#0D1424] px-3 py-2 text-[11px]">
          <span className="flex items-center gap-2 text-slate-300">
            <span
              className={`h-2 w-2 rounded-full ${
                backendOnline === true
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]'
                  : backendOnline === false
                    ? 'bg-red-400'
                    : 'bg-slate-500 animate-pulse'
              }`}
            />
            {backendOnline === true
              ? 'API Connected'
              : backendOnline === false
                ? 'API Offline'
                : 'Connecting…'}
          </span>
          <span className="font-mono text-[10px] text-slate-500">v1.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1020] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-800/75 bg-[#0B1020]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-300 hover:text-white lg:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo />
            </div>
            {analysis && (
              <div className="hidden items-center gap-2 rounded-full border border-slate-800 bg-[#111827]/80 px-3 py-1 text-xs text-slate-300 md:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="max-w-[260px] truncate">
                  {analysis.request.origin.name.split(',')[0]} →{' '}
                  {analysis.request.destination.name.split(',')[0]}
                </span>
                <span className="text-slate-600">|</span>
                <span className="tabular-nums text-slate-400">
                  {analysis.request.load_weight_lbs.toLocaleString()} lb
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {currentWeather && currentWeather.temperature_f !== null && (
              <div className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-[#111827]/80 px-3 py-1.5 text-xs text-slate-200 sm:flex">
                <Thermometer className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-semibold tabular-nums">
                  {Math.round(currentWeather.temperature_f)}°F
                </span>
                {currentWeatherLabel && (
                  <span className="text-slate-400">{currentWeatherLabel}</span>
                )}
              </div>
            )}

            {/* Real Alerts Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-label="Safety warnings and notes"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827]/80 text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {alertCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {alertCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-700/80 bg-[#0F172A]/98 p-4 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-semibold text-white">
                      Active Safety Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {warnings.length === 0 && limitations.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-400">
                      No active warnings. Run a route analysis to monitor weather & load alerts.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto">
                      {warnings.map((w, i) => (
                        <div
                          key={`w-${i}`}
                          className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-950/35 p-2.5 text-[11px] text-red-200"
                        >
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                          <span>{w}</span>
                        </div>
                      ))}
                      {limitations.map((l, i) => (
                        <div
                          key={`l-${i}`}
                          className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-[11px] text-slate-300"
                        >
                          {l}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('/plan')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-[0_6px_20px_rgba(16,185,129,0.25)] transition hover:bg-emerald-400"
            >
              Plan Route
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
