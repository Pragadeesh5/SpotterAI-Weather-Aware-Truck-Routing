import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Crosshair,
  Flame,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  Wind,
  CloudRain,
  Snowflake,
  ShieldAlert,
} from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import type { Checkpoint, HeatmapMetric, RouteOption } from '../types/routing';
import { formatDateTime, formatMiles, formatShortTime, shortenPlaceName } from '../utils/format';
import { getRiskMeta } from '../utils/risk';

type BasemapMode = 'dark' | 'satellite';

const CUSTOM_STYLE_URL = import.meta.env.VITE_MAP_STYLE_URL || '';

function buildBasemapStyle(mode: BasemapMode): maplibregl.StyleSpecification {
  const tiles =
    mode === 'satellite'
      ? [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ]
      : ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];
  const attribution =
    mode === 'satellite'
      ? 'Tiles © Esri &mdash; Source: Esri, Maxar, Earthstar Geographics'
      : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles,
        tileSize: 256,
        maxzoom: 19,
        attribution,
      },
    },
    layers: [
      {
        id: 'bg-canvas',
        type: 'background',
        paint: {
          'background-color': '#0B1020',
        },
      },
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        minzoom: 0,
        maxzoom: 20,
        paint:
          mode === 'satellite'
            ? {
                'raster-brightness-max': 0.88,
                'raster-contrast': 0.1,
                'raster-saturation': -0.05,
              }
            : {
                'raster-opacity': 0.9,
                'raster-brightness-min': 0.04,
                'raster-brightness-max': 0.78,
                'raster-contrast': 0.18,
                'raster-saturation': -0.32,
              },
      },
    ],
  };
}

function buildHeatmapGeoJson(
  routes: RouteOption[],
  selectedRouteId: string | null,
  hour: number,
  metric: HeatmapMetric,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const targetRoutes = routes.filter((r) => !selectedRouteId || r.id === selectedRouteId);
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];

  for (const route of targetRoutes) {
    for (const pt of route.heatmap_points ?? []) {
      const entry =
        pt.series.find((s) => s.h === hour) ??
        pt.series[Math.min(hour, pt.series.length - 1)];
      if (!entry) continue;

      let intensity = 0;
      if (metric === 'risk') {
        intensity = entry.score === null ? 0 : Math.min(1, Math.max(0.08, entry.score / 100));
      } else if (metric === 'wind') {
        intensity = entry.w === null ? 0 : Math.min(1, Math.max(0.04, entry.w / 55));
      } else if (metric === 'rain') {
        intensity = entry.r === null ? 0 : Math.min(1, entry.r / 1.0);
      } else if (metric === 'snow') {
        intensity = entry.s === null ? 0 : Math.min(1, entry.s / 3.0);
      }

      if (intensity <= 0.01) continue;

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [pt.lon, pt.lat] },
        properties: {
          intensity,
          wind: entry.w ?? 0,
          rain: entry.r ?? 0,
          snow: entry.s ?? 0,
          level: entry.level,
          ts: entry.ts,
        },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

function buildCheckpointPopupHtml(cp: Checkpoint, routeName: string): string {
  const meta = getRiskMeta(cp.risk.level);
  const wind = cp.weather.wind_speed_mph !== null ? `${cp.weather.wind_speed_mph} mph` : 'N/A';
  const rain = cp.weather.rain_in_hr !== null ? `${cp.weather.rain_in_hr.toFixed(2)} in/hr` : 'N/A';
  const snow = cp.weather.snow_in_hr !== null ? `${cp.weather.snow_in_hr.toFixed(2)} in/hr` : 'N/A';
  const temp = cp.weather.temperature_f !== null ? `${Math.round(cp.weather.temperature_f)}°F` : 'N/A';
  const label = cp.is_origin ? 'Origin' : cp.is_destination ? 'Destination' : `Checkpoint #${cp.index}`;

  const loadNote = cp.risk.load_rule_applied
    ? `<div style="margin-top:8px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);font-size:10.5px;color:#FDE68A;line-height:1.35;">${cp.risk.load_rule_applied}</div>`
    : '';

  return `
    <div style="min-width:210px;font-family:Inter,system-ui,sans-serif;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
        <div>
          <div style="font-size:12px;font-weight:700;color:#F8FAFC;">${label}</div>
          <div style="font-size:10.5px;color:#94A3B8;">${routeName} · ${formatMiles(cp.distance_miles, 1)}</div>
        </div>
        <span style="padding:2px 8px;border-radius:999px;font-size:10px;font-weight:600;color:${meta.color};border:1px solid ${meta.color}55;background:${meta.color}20;">
          ${meta.label}
        </span>
      </div>
      <div style="font-size:11px;color:#CBD5E1;margin-bottom:8px;">
        ETA: <strong style="color:#fff;">${formatDateTime(cp.eta_iso)}</strong>
        <div style="color:#94A3B8;font-size:10.5px;margin-top:2px;">${cp.weather.condition} · ${temp}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.14);border-radius:8px;padding:7px;">
        <div>
          <div style="font-size:9.5px;color:#94A3B8;text-transform:uppercase;">Wind</div>
          <div style="font-size:11px;font-weight:600;color:#F1F5F9;">${wind}</div>
        </div>
        <div>
          <div style="font-size:9.5px;color:#94A3B8;text-transform:uppercase;">Rain</div>
          <div style="font-size:11px;font-weight:600;color:#38BDF8;">${rain}</div>
        </div>
        <div>
          <div style="font-size:9.5px;color:#94A3B8;text-transform:uppercase;">Snow</div>
          <div style="font-size:11px;font-weight:600;color:#C4B5FD;">${snow}</div>
        </div>
      </div>
      ${loadNote}
    </div>
  `;
}

interface RouteMapProps {
  heightClass?: string;
  showSlider?: boolean;
  onRouteSelect?: (routeId: string) => void;
}

const METRIC_OPTIONS: { key: HeatmapMetric; label: string; icon: React.ReactNode }[] = [
  { key: 'risk', label: 'Risk', icon: <ShieldAlert className="h-3 w-3" /> },
  { key: 'wind', label: 'Wind', icon: <Wind className="h-3 w-3" /> },
  { key: 'rain', label: 'Rain', icon: <CloudRain className="h-3 w-3" /> },
  { key: 'snow', label: 'Snow', icon: <Snowflake className="h-3 w-3" /> },
];

export function RouteMap({
  heightClass = 'h-[400px] lg:h-[440px]',
  showSlider = true,
  onRouteSelect,
}: RouteMapProps) {
  const {
    analysis,
    selectedRouteId,
    selectedRoute,
    setSelectedRouteId,
    forecastHour,
    setForecastHour,
    heatmapMetric,
    setHeatmapMetric,
    activeCheckpointIndex,
    setActiveCheckpointIndex,
  } = useRouteAnalysis();

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const endpointMarkersRef = useRef<maplibregl.Marker[]>([]);
  const lastFittedKeyRef = useRef<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [basemap, setBasemap] = useState<BasemapMode>('dark');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [tileError, setTileError] = useState<string | null>(null);

  // Playback timer for 0-48h forecast slider
  useEffect(() => {
    if (!isPlaying || !analysis) return;
    const id = window.setInterval(() => {
      setForecastHour((prev) => (prev >= 48 ? 0 : prev + 1));
    }, 650);
    return () => window.clearInterval(id);
  }, [isPlaying, analysis, setForecastHour]);

  // Helper to get active peak readout for the current slider hour
  const sliderReadout = useMemo(() => {
    if (!selectedRoute || !selectedRoute.heatmap_points?.length) return null;
    let peakWind = 0;
    let peakRain = 0;
    let peakSnow = 0;
    let sampleTs: string | null = null;
    for (const pt of selectedRoute.heatmap_points) {
      const e = pt.series.find((s) => s.h === forecastHour);
      if (!e) continue;
      if (!sampleTs) sampleTs = e.ts;
      if (e.w !== null && e.w > peakWind) peakWind = e.w;
      if (e.r !== null && e.r > peakRain) peakRain = e.r;
      if (e.s !== null && e.s > peakSnow) peakSnow = e.s;
    }
    if (!sampleTs) return null;
    return { ts: sampleTs, peakWind, peakRain, peakSnow };
  }, [selectedRoute, forecastHour]);

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CUSTOM_STYLE_URL || buildBasemapStyle('dark'),
      center: [78.9, 13.0],
      zoom: 6,
      attributionControl: { compact: false },
    });

    map.on('load', () => {
      setTileError(null);
      setMapReady(true);
    });

    map.on('error', (evt) => {
      const msg = evt?.error?.message || '';
      if (msg && /tile|source|style/i.test(msg)) {
        setTileError('Some map tiles failed to load. Check network access.');
      }
    });

    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      endpointMarkersRef.current.forEach((m) => m.remove());
      endpointMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Switch basemap tiles cleanly without destroying overlays
  const handleToggleBasemap = () => {
    const next: BasemapMode = basemap === 'dark' ? 'satellite' : 'dark';
    setBasemap(next);
    setTileError(null);
    const map = mapRef.current;
    if (!map || CUSTOM_STYLE_URL) return;
    setMapReady(false);
    map.once('style.load', () => setMapReady(true));
    map.setStyle(buildBasemapStyle(next));
  };

  const fitToAnalysis = () => {
    const map = mapRef.current;
    if (!map || !analysis?.bounds) return;
    const [[minLon, minLat], [maxLon, maxLat]] = analysis.bounds;
    map.fitBounds(
      [
        [minLon, minLat],
        [maxLon, maxLat],
      ],
      { padding: { top: 82, bottom: 64, left: 54, right: 76 }, duration: 700, maxZoom: 12 },
    );
  };

  // Sync route lines, heatmap layer, checkpoint markers, and origin/dest pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    // Remove old dynamic layers/sources
    const removeLayer = (id: string) => {
      if (map.getLayer(id)) map.removeLayer(id);
    };
    const removeSource = (id: string) => {
      if (map.getSource(id)) map.removeSource(id);
    };

    endpointMarkersRef.current.forEach((m) => m.remove());
    endpointMarkersRef.current = [];
    popupRef.current?.remove();

    ['checkpoints-layer', 'heatmap-layer', 'route-lines-active', 'route-lines-casing', 'route-lines-inactive'].forEach(
      removeLayer,
    );
    ['checkpoints-src', 'heatmap-src', 'routes-src'].forEach(removeSource);

    if (!analysis || analysis.routes.length === 0) return;

    // 1. Heatmap source & layer (under route lines so routes stay crisp)
    map.addSource('heatmap-src', {
      type: 'geojson',
      data: buildHeatmapGeoJson(analysis.routes, selectedRouteId, forecastHour, heatmapMetric),
    });

    map.addLayer({
      id: 'heatmap-layer',
      type: 'heatmap',
      source: 'heatmap-src',
      layout: { visibility: showHeatmap ? 'visible' : 'none' },
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0, 1, 1],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, 1.0, 9, 1.6],
        'heatmap-color': [
          'interpolate',
          ['linear'],
          ['heatmap-density'],
          0, 'rgba(16,185,129,0)',
          0.22, 'rgba(16,185,129,0.34)',
          0.48, 'rgba(250,204,21,0.58)',
          0.72, 'rgba(249,115,22,0.72)',
          0.92, 'rgba(239,68,68,0.82)',
          1, 'rgba(153,27,27,0.9)',
        ],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 28, 7, 46, 11, 64],
        'heatmap-opacity': 0.72,
      },
    });

    // 2. Routes source & layers
    const routeFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = analysis.routes.map((r) => ({
      type: 'Feature',
      geometry: r.geometry,
      properties: {
        id: r.id,
        name: r.name,
        color: r.color,
        selected: r.id === selectedRouteId ? 1 : 0,
      },
    }));

    map.addSource('routes-src', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: routeFeatures },
    });

    // Unselected routes first
    map.addLayer({
      id: 'route-lines-inactive',
      type: 'line',
      source: 'routes-src',
      filter: ['==', ['get', 'selected'], 0],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 4,
        'line-opacity': 0.45,
      },
    });

    // Active route casing
    map.addLayer({
      id: 'route-lines-casing',
      type: 'line',
      source: 'routes-src',
      filter: ['==', ['get', 'selected'], 1],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#050814',
        'line-width': 9.5,
        'line-opacity': 0.8,
      },
    });

    // Active route core
    map.addLayer({
      id: 'route-lines-active',
      type: 'line',
      source: 'routes-src',
      filter: ['==', ['get', 'selected'], 1],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': 5.5,
        'line-opacity': 1,
      },
    });

    // Click handlers with clean teardown on re-sync
    const onInactiveClick = (e: maplibregl.MapLayerMouseEvent) => {
      const clickedId = e.features?.[0]?.properties?.id;
      if (typeof clickedId === 'string') {
        setSelectedRouteId(clickedId);
        onRouteSelect?.(clickedId);
      }
    };
    const onPointerEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const onPointerLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    map.on('click', 'route-lines-inactive', onInactiveClick);
    map.on('mouseenter', 'route-lines-inactive', onPointerEnter);
    map.on('mouseleave', 'route-lines-inactive', onPointerLeave);

    // 3. Risk-colored checkpoint markers for selected route
    const activeRoute = analysis.routes.find((r) => r.id === selectedRouteId) ?? analysis.routes[0];
    const cpFeatures: GeoJSON.Feature<GeoJSON.Point>[] = activeRoute.checkpoints.map((cp) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [cp.lon, cp.lat] },
      properties: {
        index: cp.index,
        color: getRiskMeta(cp.risk.level).dotColor,
        radius: cp.is_origin || cp.is_destination ? 0 : cp.index === activeCheckpointIndex ? 8 : 5.5,
      },
    }));

    map.addSource('checkpoints-src', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: cpFeatures },
    });

    map.addLayer({
      id: 'checkpoints-layer',
      type: 'circle',
      source: 'checkpoints-src',
      paint: {
        'circle-radius': ['get', 'radius'],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#F8FAFC',
        'circle-stroke-width': 1.8,
        'circle-opacity': 0.95,
      },
    });

    const onCheckpointClick = (e: maplibregl.MapLayerMouseEvent) => {
      const idx = Number(e.features?.[0]?.properties?.index);
      const cp = activeRoute.checkpoints.find((c) => c.index === idx);
      if (!cp) return;
      setActiveCheckpointIndex(idx);
      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: true })
        .setLngLat([cp.lon, cp.lat])
        .setHTML(buildCheckpointPopupHtml(cp, activeRoute.name))
        .addTo(map);
    };

    map.on('click', 'checkpoints-layer', onCheckpointClick);
    map.on('mouseenter', 'checkpoints-layer', onPointerEnter);
    map.on('mouseleave', 'checkpoints-layer', onPointerLeave);

    // 4. Origin & Destination custom HTML markers
    const makePin = (label: string, variant: 'origin' | 'dest') => {
      const el = document.createElement('div');
      el.className = 'flex items-center gap-1.5 pointer-events-auto cursor-pointer';
      const dotColor = variant === 'origin' ? '#10B981' : '#38BDF8';
      const tag = variant === 'origin' ? 'A' : 'B';
      el.innerHTML = `
        <div style="width:24px;height:24px;border-radius:999px;background:${dotColor};border:2.5px solid #0B1020;box-shadow:0 0 14px ${dotColor}aa;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#052e16;">${tag}</div>
        <div style="padding:3px 8px;border-radius:8px;background:rgba(11,16,32,0.88);border:1px solid rgba(148,163,184,0.28);color:#F8FAFC;font-size:11px;font-weight:600;white-space:nowrap;backdrop-filter:blur(8px);box-shadow:0 6px 18px rgba(0,0,0,0.45);">${label}</div>
      `;
      return el;
    };

    const originPin = new maplibregl.Marker({
      element: makePin(shortenPlaceName(analysis.request.origin.name), 'origin'),
      anchor: 'left',
    })
      .setLngLat([analysis.request.origin.lon, analysis.request.origin.lat])
      .addTo(map);

    const destPin = new maplibregl.Marker({
      element: makePin(shortenPlaceName(analysis.request.destination.name), 'dest'),
      anchor: 'left',
    })
      .setLngLat([analysis.request.destination.lon, analysis.request.destination.lat])
      .addTo(map);

    endpointMarkersRef.current = [originPin, destPin];

    // Fit camera smoothly when a new analysis loads (preserve manual zoom on route switching)
    const fitKey = `${analysis.analysis_id ?? ''}:${analysis.created_at}:${analysis.request.origin.lat},${analysis.request.origin.lon}:${analysis.request.destination.lat},${analysis.request.destination.lon}`;
    if (analysis.bounds && lastFittedKeyRef.current !== fitKey) {
      lastFittedKeyRef.current = fitKey;
      const [[minLon, minLat], [maxLon, maxLat]] = analysis.bounds;
      map.fitBounds(
        [
          [minLon, minLat],
          [maxLon, maxLat],
        ],
        { padding: { top: 82, bottom: 64, left: 54, right: 76 }, duration: 550, maxZoom: 12 },
      );
    }

    return () => {
      if (mapRef.current) {
        map.off('click', 'route-lines-inactive', onInactiveClick);
        map.off('mouseenter', 'route-lines-inactive', onPointerEnter);
        map.off('mouseleave', 'route-lines-inactive', onPointerLeave);
        map.off('click', 'checkpoints-layer', onCheckpointClick);
        map.off('mouseenter', 'checkpoints-layer', onPointerEnter);
        map.off('mouseleave', 'checkpoints-layer', onPointerLeave);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, analysis, selectedRouteId]);

  // Fast incremental heatmap update when dragging 0-48h slider or toggling metric
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !analysis) return;
    const src = map.getSource('heatmap-src') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(buildHeatmapGeoJson(analysis.routes, selectedRouteId, forecastHour, heatmapMetric));
    }
    if (map.getLayer('heatmap-layer')) {
      map.setLayoutProperty('heatmap-layer', 'visibility', showHeatmap ? 'visible' : 'none');
    }
  }, [mapReady, analysis, selectedRouteId, forecastHour, heatmapMetric, showHeatmap]);

  // Open popup when a checkpoint is clicked from the table outside the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedRoute || activeCheckpointIndex === null) return;
    const cp = selectedRoute.checkpoints.find((c) => c.index === activeCheckpointIndex);
    if (!cp) return;
    map.easeTo({ center: [cp.lon, cp.lat], duration: 450 });
    popupRef.current?.remove();
    popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: true })
      .setLngLat([cp.lon, cp.lat])
      .setHTML(buildCheckpointPopupHtml(cp, selectedRoute.name))
      .addTo(map);
  }, [activeCheckpointIndex, mapReady, selectedRoute]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-[#080D18] shadow-[0_14px_40px_rgba(2,6,23,0.55)] ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top Legend Bar */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-slate-700/60 bg-[#0B1020]/85 px-3 py-1.5 text-[11px] backdrop-blur-md">
          {analysis ? (
            analysis.routes.map((r) => {
              const active = r.id === selectedRouteId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRouteId(r.id);
                    onRouteSelect?.(r.id);
                  }}
                  className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium transition ${
                    active ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: r.color, boxShadow: active ? `0 0 8px ${r.color}` : 'none' }}
                  />
                  {r.name}
                </button>
              );
            })
          ) : (
            <span className="font-medium text-slate-300">Corridor Map Ready</span>
          )}
          <span className="hidden h-3 w-px bg-slate-700 sm:inline-block" />
          <div className="hidden items-center gap-2.5 text-[10.5px] text-slate-300 sm:flex">
            {[
              { label: 'Low', color: '#10B981' },
              { label: 'Mod', color: '#FACC15' },
              { label: 'High', color: '#F97316' },
              { label: 'Severe', color: '#EF4444' },
              { label: 'No Travel', color: '#991B1B' },
            ].map((item) => (
              <span key={item.label} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
            ))}
          </div>
        </div>

        {/* Floating 0-48h Forecast Slider */}
        {showSlider && analysis && (
          <div className="pointer-events-auto w-full max-w-[260px] rounded-xl border border-slate-700/70 bg-[#0B1020]/90 px-3 py-2 backdrop-blur-md shadow-xl">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause forecast playback' : 'Play forecast playback'}
                  className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                >
                  {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <span className="tabular-nums">+{forecastHour}h</span>
                <span className="text-[10px] font-normal text-slate-400">
                  {sliderReadout ? formatShortTime(sliderReadout.ts) : '0h–48h'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400">0–48h</span>
            </div>
            <input
              type="range"
              min={0}
              max={48}
              step={1}
              value={forecastHour}
              onChange={(e) => {
                setIsPlaying(false);
                setForecastHour(Number(e.target.value));
              }}
              aria-label="Forecast hour slider from 0 to 48 hours"
              className="forecast-slider w-full"
            />
            <div className="mt-2 flex items-center gap-1">
              {METRIC_OPTIONS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setHeatmapMetric(m.key)}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition ${
                    heatmapMetric === m.key
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                      : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Map Controls */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex flex-col gap-1.5">
        {[
          {
            icon: <Plus className="h-4 w-4" />,
            title: 'Zoom in',
            onClick: () => mapRef.current?.zoomIn(),
          },
          {
            icon: <Minus className="h-4 w-4" />,
            title: 'Zoom out',
            onClick: () => mapRef.current?.zoomOut(),
          },
          {
            icon: <Crosshair className="h-4 w-4" />,
            title: 'Fit routes to map',
            onClick: fitToAnalysis,
          },
          {
            icon: <Flame className="h-4 w-4" />,
            title: showHeatmap ? 'Hide weather heatmap' : 'Show weather heatmap',
            active: showHeatmap,
            onClick: () => setShowHeatmap((v) => !v),
          },
          {
            icon: <Layers className="h-4 w-4" />,
            title: basemap === 'dark' ? 'Switch to Satellite' : 'Switch to OpenStreetMap',
            active: basemap === 'satellite',
            onClick: handleToggleBasemap,
          },
        ].map((ctrl) => (
          <button
            key={ctrl.title}
            type="button"
            title={ctrl.title}
            aria-label={ctrl.title}
            onClick={ctrl.onClick}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border backdrop-blur-md transition ${
              ctrl.active
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700/70 bg-[#0B1020]/85 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            {ctrl.icon}
          </button>
        ))}
      </div>

      {/* Tile error notice if any */}
      {tileError && (
        <div className="pointer-events-none absolute left-3 top-14 rounded-lg border border-amber-500/40 bg-amber-950/80 px-2.5 py-1 text-[10.5px] text-amber-200 backdrop-blur-md">
          {tileError}
        </div>
      )}

      {/* Bottom Readout Badge & Honest Heatmap Source Label */}
      {analysis ? (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
          <div className="rounded-lg border border-slate-700/60 bg-[#0B1020]/82 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-md">
            Checkpoint-interpolated Open-Meteo forecast · Click any dot for ETA weather
          </div>
          {sliderReadout && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-700/70 bg-[#0B1020]/90 px-3 py-2 text-[11px] backdrop-blur-md shadow-lg">
              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Peak Wind</div>
                <div className="font-semibold text-emerald-300 tabular-nums">
                  {sliderReadout.peakWind.toFixed(1)} mph
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700/80" />
              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Peak Rain</div>
                <div className="font-semibold text-sky-300 tabular-nums">
                  {sliderReadout.peakRain.toFixed(2)} in/hr
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700/80" />
              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Peak Snow</div>
                <div className="font-semibold text-violet-300 tabular-nums">
                  {sliderReadout.peakSnow.toFixed(2)} in/hr
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#080D18]/25">
          <div className="rounded-2xl border border-slate-700/70 bg-[#0B1020]/90 px-5 py-3.5 text-center backdrop-blur-md shadow-2xl">
            <div className="text-sm font-semibold text-white">Interactive Route & Weather Map</div>
            <p className="mt-1 text-xs text-slate-400">
              Enter origin and destination to visualize up to 3 routes and 0–48h weather intensity.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
