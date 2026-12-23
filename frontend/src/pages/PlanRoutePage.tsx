import { useNavigate } from 'react-router-dom';
import { Info, ShieldCheck, Truck, Wind } from 'lucide-react';
import { useRouteAnalysis } from '../hooks/useRouteAnalysis';
import { RoutePlanForm } from '../components/RoutePlanForm';
import { ErrorBanner } from '../components/ErrorBanner';

export function PlanRoutePage() {
  const navigate = useNavigate();
  const { error, clearError } = useRouteAnalysis();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Plan a Route</h1>
        <p className="mt-1 text-sm text-slate-400">
          Enter trip parameters to compare up to 3 alternative road routes with ETA-aligned weather
          classification and load-weight rules.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={clearError} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RoutePlanForm onSuccess={() => navigate('/analysis')} />
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
              Active Load Safety Rules
            </div>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-300">
              <li className="flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-950/25 p-3">
                <Wind className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>
                  <strong className="text-red-200">Wind ≥ 55 mph:</strong> Automatic{' '}
                  <strong>No Travel</strong> classification for any load weight.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-orange-500/25 bg-orange-950/25 p-3">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                <span>
                  <strong className="text-orange-200">Wind 45–54 mph + Load &gt; 30,000 lb:</strong>{' '}
                  Escalates from Severe to <strong>No Travel</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-950/25 p-3">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong className="text-amber-200">Wind 35–44 mph + Load &gt; 40,000 lb:</strong>{' '}
                  Escalates from High to <strong>Severe</strong>.
                </span>
              </li>
            </ul>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Info className="h-4.5 w-4.5 text-sky-400" />
              Recommendation Priority
            </div>
            <ol className="mt-3 space-y-2 text-xs text-slate-300 list-decimal list-inside">
              <li>Exclude routes containing <strong>No Travel</strong> segments when safe alternatives exist.</li>
              <li>Fewest <strong>Severe</strong> weather miles (segment-weighted).</li>
              <li>Fewest <strong>High</strong> weather miles (segment-weighted).</li>
              <li>Lowest weighted <strong>average risk</strong> score.</li>
              <li>Shortest estimated <strong>travel time</strong>.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
