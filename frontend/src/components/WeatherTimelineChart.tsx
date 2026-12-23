import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CloudSun } from 'lucide-react';
import type { RouteOption } from '../types/routing';
import { formatShortTime } from '../utils/format';
import { EmptyState } from './EmptyState';

interface WeatherTimelineChartProps {
  route: RouteOption | null;
  mode?: 'eta' | 'forecast_48h';
  hoursLimit?: 24 | 48;
  height?: number;
}

export function WeatherTimelineChart({
  route,
  mode = 'eta',
  hoursLimit = 24,
  height = 200,
}: WeatherTimelineChartProps) {
  const data = useMemo(() => {
    if (!route) return [];
    if (mode === 'eta') {
      return route.checkpoints.map((cp) => ({
        label: `${Math.round(cp.distance_miles)} mi`,
        sublabel: formatShortTime(cp.eta_iso),
        wind: cp.weather.wind_speed_mph,
        rain: cp.weather.rain_in_hr,
        snow: cp.weather.snow_in_hr,
      }));
    }

    // Aggregate peak values across corridor heatmap points for each forecast hour
    const hourBuckets = new Map<
      number,
      { ts: string; wind: number | null; rain: number | null; snow: number | null }
    >();
    for (const pt of route.heatmap_points ?? []) {
      for (const s of pt.series) {
        if (s.h > hoursLimit) continue;
        const prev = hourBuckets.get(s.h) ?? { ts: s.ts, wind: null, rain: null, snow: null };
        if (s.w !== null) prev.wind = prev.wind === null ? s.w : Math.max(prev.wind, s.w);
        if (s.r !== null) prev.rain = prev.rain === null ? s.r : Math.max(prev.rain, s.r);
        if (s.s !== null) prev.snow = prev.snow === null ? s.s : Math.max(prev.snow, s.s);
        hourBuckets.set(s.h, prev);
      }
    }

    return Array.from(hourBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([h, v]) => ({
        label: h === 0 ? 'Dep' : `+${h}h`,
        sublabel: formatShortTime(v.ts),
        wind: v.wind,
        rain: v.rain,
        snow: v.snow,
      }));
  }, [route, mode, hoursLimit]);

  if (!route || data.length === 0) {
    return (
      <EmptyState
        icon={CloudSun}
        title="No Weather Telemetry Yet"
        description="Analyze a route to view real ETA-aligned wind, rain, and snowfall profiles."
      />
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="windFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
            </linearGradient>
            <linearGradient id="rainFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.32} />
              <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
            </linearGradient>
            <linearGradient id="snowFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#A78BFA" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#A78BFA" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#94A3B8', fontSize: 10.5 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="wind"
            tick={{ fill: '#94A3B8', fontSize: 10.5 }}
            axisLine={false}
            tickLine={false}
            unit=" mph"
          />
          <YAxis yAxisId="precip" orientation="right" hide domain={[0, 'auto']} />
          <Tooltip
            contentStyle={{
              backgroundColor: 'rgba(15, 23, 42, 0.96)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              borderRadius: '10px',
              fontSize: '12px',
              color: '#F1F5F9',
            }}
            formatter={(val: unknown, name: string) => {
              if (val === null || val === undefined) return ['N/A', name];
              const num = Number(val);
              if (name === 'wind') return [`${num.toFixed(1)} mph`, 'Wind'];
              if (name === 'rain') return [`${num.toFixed(2)} in/hr`, 'Rain'];
              return [`${num.toFixed(2)} in/hr`, 'Snow'];
            }}
          />
          <Area
            yAxisId="wind"
            type="monotone"
            dataKey="wind"
            stroke="#10B981"
            strokeWidth={2}
            fill="url(#windFill)"
            connectNulls={false}
          />
          <Area
            yAxisId="precip"
            type="monotone"
            dataKey="rain"
            stroke="#38BDF8"
            strokeWidth={2}
            fill="url(#rainFill)"
            connectNulls={false}
          />
          <Area
            yAxisId="precip"
            type="monotone"
            dataKey="snow"
            stroke="#A78BFA"
            strokeWidth={2}
            fill="url(#snowFill)"
            connectNulls={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
