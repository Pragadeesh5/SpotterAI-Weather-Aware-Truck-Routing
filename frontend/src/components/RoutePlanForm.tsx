import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  Loader2,
  MapPin,
  Radio,
  Truck,
} from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import type { LocationOption, RouteAnalysisResponse, SamplingInterval } from '../types/routing';
import { getDefaultDeparture } from '../utils/format';
import { LocationAutocomplete } from './LocationAutocomplete';

const INTERVAL_OPTIONS: SamplingInterval[] = [10, 25, 50];

interface RoutePlanFormProps {
  compact?: boolean;
  onSuccess?: (result: RouteAnalysisResponse) => void;
}

export function RoutePlanForm({ compact = false, onSuccess }: RoutePlanFormProps) {
  const { runAnalysis, isAnalyzing, analysis } = useRouteAnalysis();
  const defaultDep = getDefaultDeparture();

  const [originOption, setOriginOption] = useState<LocationOption | null>(
    analysis?.request.origin
      ? {
          name: analysis.request.origin.name,
          display_name: analysis.request.origin.name,
          lat: analysis.request.origin.lat,
          lon: analysis.request.origin.lon,
        }
      : null,
  );
  const [originText, setOriginText] = useState(analysis?.request.origin.name ?? '');

  const [destOption, setDestOption] = useState<LocationOption | null>(
    analysis?.request.destination
      ? {
          name: analysis.request.destination.name,
          display_name: analysis.request.destination.name,
          lat: analysis.request.destination.lat,
          lon: analysis.request.destination.lon,
        }
      : null,
  );
  const [destText, setDestText] = useState(analysis?.request.destination.name ?? '');

  const [departureDate, setDepartureDate] = useState(defaultDep.date);
  const [departureTime, setDepartureTime] = useState(defaultDep.time);
  const [loadWeight, setLoadWeight] = useState<string>(
    analysis?.request.load_weight_lbs ? String(analysis.request.load_weight_lbs) : '40000',
  );
  const [intervalMiles, setIntervalMiles] = useState<SamplingInterval>(
    analysis?.request.sampling_interval_miles ?? 25,
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!originText.trim()) errs.origin = 'Enter an origin location.';
    if (!destText.trim()) errs.destination = 'Enter a destination location.';
    if (
      originText.trim() &&
      destText.trim() &&
      originText.trim().toLowerCase() === destText.trim().toLowerCase()
    ) {
      errs.destination = 'Destination must differ from origin.';
    }
    if (!departureDate) errs.date = 'Select a departure date.';
    if (!departureTime) errs.time = 'Select a departure time.';

    const weightNum = Number(loadWeight);
    if (!loadWeight.trim() || !Number.isFinite(weightNum) || weightNum < 0) {
      errs.loadWeight = 'Enter a valid load weight (0 – 200,000 lb).';
    } else if (weightNum > 200000) {
      errs.loadWeight = 'Maximum supported load weight is 200,000 lb.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const localDt = new Date(`${departureDate}T${departureTime}:00`);
    const isoUtc = Number.isNaN(localDt.getTime())
      ? new Date().toISOString()
      : localDt.toISOString();

    const result = await runAnalysis({
      origin: {
        name: originOption?.display_name ?? originText.trim(),
        lat: originOption?.lat ?? null,
        lon: originOption?.lon ?? null,
      },
      destination: {
        name: destOption?.display_name ?? destText.trim(),
        lat: destOption?.lat ?? null,
        lon: destOption?.lon ?? null,
      },
      departure_datetime: isoUtc,
      load_weight_lbs: Number(loadWeight),
      sampling_interval_miles: intervalMiles,
      save_analysis: true,
    });

    if (result && onSuccess) {
      onSuccess(result);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`surface-card rounded-2xl ${compact ? 'p-5' : 'p-6'}`}
      noValidate
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">Route Planning</h2>
            {!compact && (
              <p className="text-xs text-slate-400">
                Evaluate up to 3 real road corridors with ETA-aligned weather
              </p>
            )}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <Radio className="h-3 w-3 animate-pulse" />
          Live API
        </span>
      </div>

      <div className={`grid gap-3.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 md:grid-cols-2'}`}>
        <LocationAutocomplete
          label="Origin"
          placeholder="e.g. Dallas, TX"
          value={originOption}
          inputText={originText}
          onInputChange={(text) => {
            setOriginText(text);
            setOriginOption(null);
            if (fieldErrors.origin) setFieldErrors((p) => ({ ...p, origin: '' }));
          }}
          onSelect={(opt) => {
            setOriginOption(opt);
            setOriginText(opt.display_name ?? opt.name);
            setFieldErrors((p) => ({ ...p, origin: '' }));
          }}
          onClear={() => {
            setOriginOption(null);
            setOriginText('');
          }}
          error={fieldErrors.origin}
        />

        <LocationAutocomplete
          label="Destination"
          placeholder="e.g. Houston, TX"
          value={destOption}
          inputText={destText}
          onInputChange={(text) => {
            setDestText(text);
            setDestOption(null);
            if (fieldErrors.destination) setFieldErrors((p) => ({ ...p, destination: '' }));
          }}
          onSelect={(opt) => {
            setDestOption(opt);
            setDestText(opt.display_name ?? opt.name);
            setFieldErrors((p) => ({ ...p, destination: '' }));
          }}
          onClear={() => {
            setDestOption(null);
            setDestText('');
          }}
          error={fieldErrors.destination}
        />
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="dep-date" className="mb-1.5 block text-xs font-medium text-slate-300">
            Departure Date
          </label>
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              id="dep-date"
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700/70 bg-[#0E1627] py-2.5 pl-9 pr-2.5 text-xs text-slate-100 focus:border-emerald-400/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          {fieldErrors.date && <p className="mt-1 text-xs text-red-400">{fieldErrors.date}</p>}
        </div>

        <div>
          <label htmlFor="dep-time" className="mb-1.5 block text-xs font-medium text-slate-300">
            Time
          </label>
          <div className="relative flex items-center">
            <Clock className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              id="dep-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full rounded-xl border border-slate-700/70 bg-[#0E1627] py-2.5 pl-9 pr-2.5 text-xs text-slate-100 focus:border-emerald-400/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          {fieldErrors.time && <p className="mt-1 text-xs text-red-400">{fieldErrors.time}</p>}
        </div>

        <div>
          <label htmlFor="load-weight" className="mb-1.5 block text-xs font-medium text-slate-300">
            Load Weight (lbs)
          </label>
          <div className="relative flex items-center">
            <Truck className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              id="load-weight"
              type="number"
              min={0}
              max={200000}
              step={500}
              value={loadWeight}
              onChange={(e) => {
                setLoadWeight(e.target.value);
                if (fieldErrors.loadWeight) setFieldErrors((p) => ({ ...p, loadWeight: '' }));
              }}
              placeholder="40000"
              className={`w-full rounded-xl border bg-[#0E1627] py-2.5 pl-9 pr-3 text-xs text-slate-100 focus:outline-none focus:ring-2 ${
                fieldErrors.loadWeight
                  ? 'border-red-500/60 focus:border-red-400 focus:ring-red-500/25'
                  : 'border-slate-700/70 focus:border-emerald-400/70 focus:ring-emerald-500/20'
              }`}
            />
          </div>
          {fieldErrors.loadWeight && (
            <p className="mt-1 text-xs text-red-400">{fieldErrors.loadWeight}</p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <span className="mb-1.5 block text-xs font-medium text-slate-300">
          Checkpoint Sampling Interval
        </span>
        <div className="grid grid-cols-3 gap-2">
          {INTERVAL_OPTIONS.map((mi) => {
            const active = intervalMiles === mi;
            return (
              <button
                key={mi}
                type="button"
                onClick={() => setIntervalMiles(mi)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.18)]'
                    : 'border-slate-700/70 bg-[#0E1627] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                {mi} mi
              </button>
            );
          })}
        </div>
      </div>

      {!compact && Number(loadWeight) > 30000 && (
        <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          {Number(loadWeight) > 40000
            ? 'Heavy load (>40,000 lb): Wind 35–44 mph escalates to Severe; 45–54 mph escalates to No Travel.'
            : 'Moderate-heavy load (>30,000 lb): Wind 45–54 mph escalates to No Travel.'}
        </div>
      )}

      <button
        type="submit"
        disabled={isAnalyzing}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_rgba(16,185,129,0.28)] transition hover:from-emerald-400 hover:to-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isAnalyzing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Analyzing Routes & Weather…
          </>
        ) : (
          <>
            Analyze Routes
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
