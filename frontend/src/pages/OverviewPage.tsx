import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  CloudSun,
  History,
  Route,
  Scale,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import heroTruckImg from '../assets/hero-truck.jpg';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import { RoutePlanForm } from '../components/RoutePlanForm';
import { RouteMap } from '../components/RouteMap';
import { RouteComparisonCards } from '../components/RouteComparisonCards';
import { WeatherTimelineChart } from '../components/WeatherTimelineChart';
import { ErrorBanner } from '../components/ErrorBanner';
import { EmptyState } from '../components/EmptyState';
import { RouteAnalysisSkeleton } from '../components/LoadingSkeleton';
import { formatDateTime, formatDuration, formatMiles, shortenPlaceName } from '../utils/format';
import { getRiskMeta } from '../utils/risk';

export function OverviewPage() {
  const navigate = useNavigate();
  const {
    analysis,
    selectedRoute,
    isAnalyzing,
    error,
    clearError,
    savedAnalyses,
    loadSavedAnalysis,
    removeSavedAnalysis,
  } = useRouteAnalysis();

  const stats = savedAnalyses?.stats;
  const recentItems = savedAnalyses?.results ?? [];

  return (
    <div className="space-y-5">
      {/* Hero Banner matching visual design reference */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0D1424]"
      >
        <img
          src={heroTruckImg}
          alt="Freight truck on highway at twilight"
          className="h-44 w-full object-cover object-right opacity-85 sm:h-48"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1020] via-[#0B1020]/85 to-[#0B1020]/20" />
        <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-9">
          <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur-sm">
            <Activity className="h-3 w-3" />
            Freight Weather Risk Intelligence
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Plan Smarter. <span className="text-emerald-400">Drive Safer.</span>
          </h1>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            Compare up to three real road corridors using ETA-aligned weather forecasts, load
            weight safety rules, and deterministic risk prioritization.
          </p>
        </div>
      </motion.section>

      {error && <ErrorBanner message={error} onDismiss={clearError} />}

      {/* Main Split: Route Planner + Interactive Map */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <RoutePlanForm compact />
        </div>
        <div className="lg:col-span-7">
          <RouteMap heightClass="h-[380px] lg:h-full lg:min-h-[420px]" />
        </div>
      </section>

      {/* Active Route Comparison & Weather Intelligence */}
      {isAnalyzing ? (
        <RouteAnalysisSkeleton />
      ) : analysis ? (
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-4.5 w-4.5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Route Comparison</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/analysis')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Full Analysis
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <RouteComparisonCards
              compact
              onViewRoute={() => navigate('/analysis')}
            />
          </div>

          <div className="flex flex-col gap-3 xl:col-span-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CloudSun className="h-4.5 w-4.5 text-sky-400" />
                <h2 className="text-base font-semibold text-white">Weather Intelligence</h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/weather')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300"
              >
                Explore 48h
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="surface-card flex flex-1 flex-col justify-between rounded-2xl p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">
                  {selectedRoute?.name} — Corridor ETA Weather
                </span>
                <div className="flex items-center gap-2.5 text-[10.5px]">
                  <span className="flex items-center gap-1 text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Wind
                  </span>
                  <span className="flex items-center gap-1 text-sky-300">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    Rain
                  </span>
                  <span className="flex items-center gap-1 text-violet-300">
                    <span className="h-2 w-2 rounded-full bg-violet-400" />
                    Snow
                  </span>
                </div>
              </div>
              <WeatherTimelineChart route={selectedRoute} mode="eta" height={190} />
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
                {analysis.recommendation.is_safe_recommendation ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
                )}
                <span className="line-clamp-2">{analysis.recommendation.reason}</span>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Real Persisted Summary Stats & Recent Route Analyses */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Saved Analyses</span>
              <Route className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white tabular-nums">
              {stats ? stats.total_analyses : 0}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">Persisted in backend database</p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Travelable Routes</span>
              <CheckCircle2 className="h-4 w-4 text-sky-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white tabular-nums">
              {stats ? stats.safe_analyses : 0}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">Without No Travel segments</p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">No Travel Flagged</span>
              <ShieldAlert className="h-4 w-4 text-red-400" />
            </div>
            <div className="mt-2 text-2xl font-bold text-white tabular-nums">
              {stats ? stats.no_travel_flagged : 0}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">High wind or severe precipitation</p>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h2 className="text-sm font-semibold text-white">Recent Route Analyses</h2>
            </div>
            {recentItems.length > 0 && (
              <span className="text-[11px] text-slate-400">{recentItems.length} recent</span>
            )}
          </div>

          {recentItems.length === 0 ? (
            <EmptyState
              icon={Route}
              title="No Route Analyses Yet"
              description="Submit an origin, destination, departure time, and load weight above to analyze real road corridors with live Open-Meteo weather forecasts."
              action={
                <button
                  type="button"
                  onClick={() => navigate('/plan')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25"
                >
                  Open Route Planner
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800/80 text-left text-xs">
                <thead className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4">Corridor</th>
                    <th className="px-3 py-2.5">Departure</th>
                    <th className="px-3 py-2.5">Load</th>
                    <th className="px-3 py-2.5">Recommended</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {recentItems.slice(0, 6).map((item) => {
                    const meta = getRiskMeta(item.recommended_status);
                    return (
                      <tr key={item.id} className="hover:bg-slate-800/35 transition">
                        <td className="py-3 pr-4 font-medium text-slate-100">
                          {shortenPlaceName(item.origin_name)} →{' '}
                          {shortenPlaceName(item.destination_name)}
                          <div className="text-[10.5px] text-slate-500">
                            {item.route_count} routes · {item.sampling_interval_miles} mi interval
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-500" />
                            {formatDateTime(item.departure_iso)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-300">
                          {item.load_weight_lbs.toLocaleString()} lb
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-200">
                          {item.recommended_route_name} · {formatMiles(item.recommended_distance_miles, 0)} (
                          {formatDuration(item.recommended_duration_seconds)})
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                          >
                            {item.has_no_travel ? 'No Travel Alert' : meta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await loadSavedAnalysis(item.id);
                                if (ok) navigate('/analysis');
                              }}
                              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              aria-label="Delete saved analysis"
                              onClick={() => void removeSavedAnalysis(item.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
