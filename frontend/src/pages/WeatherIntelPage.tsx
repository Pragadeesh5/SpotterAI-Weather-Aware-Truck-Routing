import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CloudRain, CloudSun, Snowflake, Wind } from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import { RouteMap } from '../components/RouteMap';
import { WeatherTimelineChart } from '../components/WeatherTimelineChart';
import { EmptyState } from '../components/EmptyState';

export function WeatherIntelPage() {
  const navigate = useNavigate();
  const { analysis, selectedRoute, setSelectedRouteId, forecastHour } = useRouteAnalysis();
  const [hoursLimit, setHoursLimit] = useState<24 | 48>(48);

  if (!analysis || !selectedRoute) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Weather Intelligence</h1>
          <p className="mt-1 text-sm text-slate-400">
            Explore hourly wind, rain, snow, and load-adjusted risk along the selected route
            corridor across a 0–48 hour forecast horizon.
          </p>
        </div>
        <EmptyState
          icon={CloudSun}
          title="No Forecast Corridor Loaded"
          description="Analyze a trip first to load real Open-Meteo hourly forecast series and interactive 0–48h corridor heatmaps."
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
          <h1 className="text-2xl font-bold tracking-tight text-white">Weather Intelligence</h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Checkpoint-interpolated Open-Meteo hourly forecast heatmap · Active offset: +
            {forecastHour}h from departure
          </p>
        </div>
        <div className="flex items-center gap-2">
          {analysis.routes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRouteId(r.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                r.id === selectedRoute.id
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-white'
                  : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.color }} />
              {r.name}
            </button>
          ))}
        </div>
      </div>

      {/* Large Heatmap Explorer */}
      <RouteMap heightClass="h-[480px]" showSlider />

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Peak Wind (ETA)</span>
            <Wind className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {selectedRoute.risk_summary.max_wind_mph !== null
              ? `${selectedRoute.risk_summary.max_wind_mph} mph`
              : 'N/A'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Severe ≥ 45 mph · No Travel ≥ 55 mph
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Peak Rain (ETA)</span>
            <CloudRain className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {selectedRoute.risk_summary.max_rain_in_hr !== null
              ? `${selectedRoute.risk_summary.max_rain_in_hr.toFixed(2)} in/hr`
              : 'N/A'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Severe 0.50–1.00 · No Travel &gt; 1.00 in/hr
          </p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Peak Snow (ETA)</span>
            <Snowflake className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {selectedRoute.risk_summary.max_snow_in_hr !== null
              ? `${selectedRoute.risk_summary.max_snow_in_hr.toFixed(2)} in/hr`
              : 'N/A'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Severe 2.0–3.0 · No Travel &gt; 3.0 in/hr
          </p>
        </div>
      </div>

      {/* 0-48h Timeline Chart */}
      <section className="surface-card rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Corridor Peak Forecast Timeline ({selectedRoute.name})
            </h2>
            <p className="text-xs text-slate-400">
              Maximum forecast intensity across sampled corridor checkpoints per hour from
              departure.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0E1627] p-1">
            {([24, 48] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHoursLimit(h)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                  hoursLimit === h
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Next {h}h
              </button>
            ))}
          </div>
        </div>
        <WeatherTimelineChart
          route={selectedRoute}
          mode="forecast_48h"
          hoursLimit={hoursLimit}
          height={270}
        />
      </section>
    </div>
  );
}
