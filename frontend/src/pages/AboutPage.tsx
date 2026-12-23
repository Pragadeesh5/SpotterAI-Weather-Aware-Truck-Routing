import { Database, Layers, ShieldAlert, Workflow } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          About & Documentation
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Architecture overview, exact risk & load classification thresholds, API integrations, and
          known limitations.
        </p>
      </div>

      {/* Exact Risk Threshold Matrix */}
      <section className="surface-card rounded-2xl p-6">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <ShieldAlert className="h-5 w-5 text-emerald-400" />
          Weather Risk Thresholds
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
            <thead className="bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3 text-emerald-300">Low (0)</th>
                <th className="px-4 py-3 text-yellow-300">Moderate (25)</th>
                <th className="px-4 py-3 text-orange-300">High (50)</th>
                <th className="px-4 py-3 text-red-300">Severe (75)</th>
                <th className="px-4 py-3 text-red-400">No Travel (100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              <tr>
                <td className="px-4 py-3 font-semibold">Wind (mph)</td>
                <td className="px-4 py-3">&lt; 25</td>
                <td className="px-4 py-3">25 – 34 (&lt;35)</td>
                <td className="px-4 py-3">35 – 44 (&lt;45)</td>
                <td className="px-4 py-3">45 – 54 (&lt;55)</td>
                <td className="px-4 py-3 font-semibold text-red-300">≥ 55</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold">Rain (in/hr)</td>
                <td className="px-4 py-3">&lt; 0.10</td>
                <td className="px-4 py-3">0.10 – 0.25</td>
                <td className="px-4 py-3">0.25 – 0.50</td>
                <td className="px-4 py-3">0.50 – 1.00</td>
                <td className="px-4 py-3 font-semibold text-red-300">&gt; 1.00</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold">Snow (in/hr)</td>
                <td className="px-4 py-3">&lt; 0.5</td>
                <td className="px-4 py-3">0.5 – 1.0</td>
                <td className="px-4 py-3">1.0 – 2.0</td>
                <td className="px-4 py-3">2.0 – 3.0</td>
                <td className="px-4 py-3 font-semibold text-red-300">&gt; 3.0</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 text-xs text-slate-300">
          <div className="rounded-xl border border-red-500/30 bg-red-950/25 p-3.5">
            <div className="font-semibold text-red-200">≥ 55 mph Wind</div>
            <p className="mt-1">No Travel for every load weight.</p>
          </div>
          <div className="rounded-xl border border-orange-500/30 bg-orange-950/25 p-3.5">
            <div className="font-semibold text-orange-200">45–54 mph + &gt;30,000 lb</div>
            <p className="mt-1">Escalates from Severe to No Travel.</p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3.5">
            <div className="font-semibold text-amber-200">35–44 mph + &gt;40,000 lb</div>
            <p className="mt-1">Escalates from High to Severe.</p>
          </div>
        </div>
      </section>

      {/* Architecture & APIs */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="surface-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Layers className="h-5 w-5 text-sky-400" />
            External APIs & Zero-Key Strategy
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              <strong className="text-white">Geocoding:</strong> Photon (Komoot) for fast
              search-as-you-type autocomplete, with Nominatim fallback and 1-hour Django caching.
            </li>
            <li>
              <strong className="text-white">Routing:</strong> OSRM public API (
              <code>alternatives=3</code>) primary + Valhalla (<code>alternates=2</code>) supplement
              for distinct corridors, plus optional OpenRouteService when{' '}
              <code>ORS_API_KEY</code> is configured. Duplicate corridors are filtered out and
              never fabricated.
            </li>
            <li>
              <strong className="text-white">Weather:</strong> Open-Meteo batch hourly forecast
              API (<code>wind_speed_10m</code>, <code>rain</code>, <code>snowfall</code>,{' '}
              <code>temperature_2m</code>, <code>weather_code</code>) in mph &amp; inches/hr.
            </li>
            <li>
              <strong className="text-white">Mapping:</strong> MapLibre GL JS with OpenStreetMap
              raster tiles (zero API key required), Esri Satellite toggle, and a WebGL heatmap
              layer.
            </li>
          </ul>
        </section>

        <section className="surface-card rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Workflow className="h-5 w-5 text-emerald-400" />
            Backend Pipeline & Honesty Notes
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>
              <strong className="text-white">Checkpoints:</strong> Great-circle interpolation along
              the exact GeoJSON polyline at 10, 25, or 50-mile intervals, with midpoint segment
              mileage summing to total route distance.
            </li>
            <li>
              <strong className="text-white">ETA Matching:</strong> Every checkpoint queries the
              hourly forecast bucket matching the truck’s estimated arrival time (not just current
              time). Out-of-horizon timestamps remain explicitly unavailable.
            </li>
            <li>
              <strong className="text-white">Heatmap Limitation:</strong> Open-Meteo does not
              provide radar raster tiles, so the 0–48h heatmap visualizes real checkpoint-interpolated
              hourly forecast intensity along the route corridor.
            </li>
          </ul>
        </section>
      </div>

      <section className="surface-card rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-300">
        <Database className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-400" />
        <div>
          <strong className="text-white">Persistence & Deployment:</strong> Recent route analyses
          are stored via Django ORM (SQLite by default) so the dashboard displays real history and
          empty states with zero mock metrics. All external requests run server-side with timeouts,
          validation, logging, and environment-based CORS configuration.
        </div>
      </section>
    </div>
  );
}
