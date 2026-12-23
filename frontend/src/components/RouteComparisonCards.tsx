import { ArrowRight, CheckCircle2, ShieldAlert, AlertTriangle } from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import type { RouteOption } from '../types/routing';
import { formatDuration, formatMiles, formatShortTime } from '../utils/format';
import { getRiskMeta } from '../utils/risk';
import { RiskGauge } from './RiskGauge';

interface RouteComparisonCardsProps {
  onViewRoute?: (route: RouteOption) => void;
  compact?: boolean;
}

export function RouteComparisonCards({ onViewRoute, compact = false }: RouteComparisonCardsProps) {
  const { analysis, selectedRouteId, setSelectedRouteId } = useRouteAnalysis();

  if (!analysis || analysis.routes.length === 0) return null;

  const { recommendation, routes } = analysis;

  return (
    <div className="space-y-3">
      {/* Safety Warnings Banner */}
      {recommendation.safety_warnings.length > 0 && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/35 px-4 py-3 text-xs text-red-200">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div className="space-y-1">
              {recommendation.safety_warnings.map((w, i) => (
                <p key={i} className="leading-relaxed">
                  {w}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className={`grid grid-cols-1 gap-4 ${routes.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
        {routes.map((route) => {
          const isSelected = route.id === selectedRouteId;
          const isRec = Boolean(route.is_recommended);
          const hasNoTravel = route.risk_summary.has_no_travel;
          const statusMeta = getRiskMeta(route.risk_summary.overall_status);

          return (
            <div
              key={route.id}
              onClick={() => setSelectedRouteId(route.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedRouteId(route.id);
                }
              }}
              className={`surface-card surface-card-hover relative flex cursor-pointer flex-col rounded-2xl p-4 sm:p-5 text-left transition ${
                isSelected
                  ? 'border-emerald-400/55 ring-1 ring-emerald-400/30'
                  : hasNoTravel
                    ? 'border-red-600/45'
                    : ''
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: route.color,
                      boxShadow: `0 0 10px ${route.color}88`,
                    }}
                  />
                  <span className="truncate text-sm font-semibold text-white">{route.name}</span>
                  {route.rank && (
                    <span className="text-[10px] font-medium text-slate-400">#{route.rank}</span>
                  )}
                </div>

                {isRec ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-950">
                    <CheckCircle2 className="h-3 w-3" />
                    Recommended
                  </span>
                ) : hasNoTravel ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-500/50 bg-red-900/50 px-2.5 py-0.5 text-[10.5px] font-semibold text-red-200">
                    <AlertTriangle className="h-3 w-3" />
                    No Travel
                  </span>
                ) : (
                  <span
                    className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.bgClass} ${statusMeta.textClass} ${statusMeta.borderClass}`}
                  >
                    {statusMeta.label}
                  </span>
                )}
              </div>

              {!compact && (
                <p className="mt-1 truncate text-[11px] text-slate-400">
                  via {route.summary || 'Primary corridor'} · {route.provider.toUpperCase()}
                </p>
              )}

              {/* Metrics */}
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                <div>
                  <div className="text-base font-bold text-white tabular-nums">
                    {formatMiles(route.distance_miles, 0)}
                  </div>
                  <div className="text-[10.5px] text-slate-400">Distance</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white tabular-nums">
                    {formatDuration(route.duration_seconds)}
                  </div>
                  <div className="text-[10.5px] text-slate-400">Duration</div>
                </div>
                <div>
                  <div className="text-base font-bold text-white tabular-nums">
                    {formatShortTime(route.eta_iso)}
                  </div>
                  <div className="text-[10.5px] text-slate-400">ETA</div>
                </div>
              </div>

              {/* Risk Gauge & Segment Miles */}
              <div className="mt-3.5 flex items-center gap-3">
                <RiskGauge
                  value={route.risk_summary.avg_risk}
                  hasNoTravel={hasNoTravel}
                  size={78}
                />
                <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                  {hasNoTravel && (
                    <div className="flex items-center justify-between gap-2 text-red-300 font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-red-600" />
                        No Travel
                      </span>
                      <span className="tabular-nums">
                        {formatMiles(route.risk_summary.no_travel_miles, 1)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-red-500" />
                      Severe
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatMiles(route.risk_summary.severe_miles, 1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-orange-500" />
                      High
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatMiles(route.risk_summary.high_miles, 1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-yellow-400" />
                      Moderate
                    </span>
                    <span className="tabular-nums">
                      {formatMiles(route.risk_summary.moderate_miles, 1)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Row */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
                <span className="text-[10.5px] text-slate-400">
                  {route.checkpoint_count} checkpoints
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedRouteId(route.id);
                    onViewRoute?.(route);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  View Details
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Deterministic Recommendation Rationale */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-2.5 text-xs text-emerald-100">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        <span className="font-semibold text-emerald-300">Recommendation Logic:</span>
        <span className="text-slate-200">{recommendation.reason}</span>
      </div>
    </div>
  );
}
