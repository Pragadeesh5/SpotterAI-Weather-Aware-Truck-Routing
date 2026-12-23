import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  ListChecks,
  Navigation,
  Scale,
} from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import { RouteMap } from '../components/RouteMap';
import { RouteComparisonCards } from '../components/RouteComparisonCards';
import { CheckpointTable } from '../components/CheckpointTable';
import { WeatherTimelineChart } from '../components/WeatherTimelineChart';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { formatDateTime, formatDuration, formatMiles } from '../utils/format';

export function RouteAnalysisPage() {
  const navigate = useNavigate();
  const {
    analysis,
    selectedRoute,
    error,
    clearError,
    activeCheckpointIndex,
    setActiveCheckpointIndex,
  } = useRouteAnalysis();
  const [detailTab, setDetailTab] = useState<'checkpoints' | 'directions'>('checkpoints');

  if (!analysis) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Route Analysis</h1>
          <p className="mt-1 text-sm text-slate-400">
            Compare generated route options, inspect risk-weighted segments, and review turn-by-turn
            directions.
          </p>
        </div>
        <EmptyState
          icon={BarChart3}
          title="No Active Route Analysis"
          description="Plan a route first to compare up to three real corridors with checkpoint-level ETA weather forecasts."
          action={
            <button
              type="button"
              onClick={() => navigate('/plan')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Plan a Route
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Route Analysis</h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            {analysis.request.origin.name} → {analysis.request.destination.name} · Departs{' '}
            {formatDateTime(analysis.request.departure_datetime)} ·{' '}
            {analysis.request.load_weight_lbs.toLocaleString()} lb ·{' '}
            {analysis.request.sampling_interval_miles} mi checkpoints
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/plan')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
        >
          Modify Trip
        </button>
      </div>

      {error && <ErrorBanner message={error} onDismiss={clearError} />}

      {/* Provider limitations note if fewer than 3 routes were returned */}
      {analysis.meta.limitations.length > 0 && (
        <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-300">
          {analysis.meta.limitations.map((lim, i) => (
            <p key={i}>{lim}</p>
          ))}
        </div>
      )}

      {/* Side-by-side comparison cards */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Scale className="h-4.5 w-4.5 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">
            Alternative Routes ({analysis.routes.length})
          </h2>
        </div>
        <RouteComparisonCards />
      </section>

      {/* Interactive Map */}
      <RouteMap heightClass="h-[460px]" />

      {/* Selected Route Details */}
      {selectedRoute && (
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="surface-card rounded-2xl p-5 xl:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                {selectedRoute.name} — Corridor Weather Profile
              </h3>
              <span className="text-[11px] text-slate-400">
                {formatMiles(selectedRoute.distance_miles, 1)} ·{' '}
                {formatDuration(selectedRoute.duration_seconds)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Wind (mph), Rain (in/hr), and Snow (in/hr) evaluated at truck ETA per checkpoint.
            </p>
            <div className="mt-4">
              <WeatherTimelineChart route={selectedRoute} mode="eta" height={230} />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-[#0E1627] p-3 text-xs">
              <div>
                <div className="text-[10px] uppercase text-slate-400">Max Wind</div>
                <div className="mt-0.5 font-semibold text-emerald-300 tabular-nums">
                  {selectedRoute.risk_summary.max_wind_mph !== null
                    ? `${selectedRoute.risk_summary.max_wind_mph} mph`
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Max Rain</div>
                <div className="mt-0.5 font-semibold text-sky-300 tabular-nums">
                  {selectedRoute.risk_summary.max_rain_in_hr !== null
                    ? `${selectedRoute.risk_summary.max_rain_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-400">Max Snow</div>
                <div className="mt-0.5 font-semibold text-violet-300 tabular-nums">
                  {selectedRoute.risk_summary.max_snow_in_hr !== null
                    ? `${selectedRoute.risk_summary.max_snow_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </div>
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-5 xl:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0E1627] p-1">
                <button
                  type="button"
                  onClick={() => setDetailTab('checkpoints')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    detailTab === 'checkpoints'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Checkpoints ({selectedRoute.checkpoint_count})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('directions')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    detailTab === 'directions'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Route Summary ({selectedRoute.steps.length})
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                Click any checkpoint row to focus on map
              </span>
            </div>

            {detailTab === 'checkpoints' ? (
              <div className="max-h-[340px] overflow-y-auto pr-1">
                <CheckpointTable
                  route={selectedRoute}
                  activeIndex={activeCheckpointIndex}
                  onSelectCheckpoint={(idx) => setActiveCheckpointIndex(idx)}
                />
              </div>
            ) : (
              <ol className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {selectedRoute.steps.map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0E1627]/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-semibold text-slate-300">
                        {i + 1}
                      </span>
                      <span className="text-slate-200">{step.instruction}</span>
                    </div>
                    <span className="whitespace-nowrap text-slate-400 tabular-nums">
                      {formatMiles(step.distance_miles, 1)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
