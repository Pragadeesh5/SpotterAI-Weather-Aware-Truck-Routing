import type { RouteOption } from '../types/routing';
import { formatDateTime, formatMiles } from '../utils/format';
import { getRiskMeta } from '../utils/risk';

interface CheckpointTableProps {
  route: RouteOption;
  activeIndex: number | null;
  onSelectCheckpoint: (index: number) => void;
}

export function CheckpointTable({
  route,
  activeIndex,
  onSelectCheckpoint,
}: CheckpointTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-800/90 bg-[#0E1627]/80">
      <table className="min-w-full divide-y divide-slate-800/90 text-left text-xs">
        <thead className="bg-slate-900/70 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
          <tr>
            <th className="px-4 py-3">Point</th>
            <th className="px-4 py-3">Distance</th>
            <th className="px-4 py-3">Seg. Miles</th>
            <th className="px-4 py-3">Truck ETA</th>
            <th className="px-4 py-3">Wind</th>
            <th className="px-4 py-3">Rain</th>
            <th className="px-4 py-3">Snow</th>
            <th className="px-4 py-3">Risk</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {route.checkpoints.map((cp) => {
            const meta = getRiskMeta(cp.risk.level);
            const selected = activeIndex === cp.index;
            return (
              <tr
                key={cp.index}
                onClick={() => onSelectCheckpoint(cp.index)}
                className={`cursor-pointer transition ${
                  selected ? 'bg-emerald-500/12' : 'hover:bg-slate-800/45'
                }`}
              >
                <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-200">
                  {cp.is_origin
                    ? 'Origin'
                    : cp.is_destination
                      ? 'Destination'
                      : `#${cp.index}`}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-300">
                  {formatMiles(cp.distance_miles, 1)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-400">
                  {formatMiles(cp.segment_miles, 1)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-slate-300">
                  {formatDateTime(cp.eta_iso)}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-200">
                  {cp.weather.wind_speed_mph !== null
                    ? `${cp.weather.wind_speed_mph} mph`
                    : 'N/A'}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-sky-300">
                  {cp.weather.rain_in_hr !== null
                    ? `${cp.weather.rain_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-violet-300">
                  {cp.weather.snow_in_hr !== null
                    ? `${cp.weather.snow_in_hr.toFixed(2)} in/hr`
                    : 'N/A'}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  <span
                    title={cp.risk.load_rule_applied ?? undefined}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                    {meta.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
