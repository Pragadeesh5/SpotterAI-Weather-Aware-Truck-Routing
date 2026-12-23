import type { RiskLevelKey } from '../types/routing';

export interface RiskMeta {
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  dotColor: string;
}

export const RISK_META: Record<RiskLevelKey, RiskMeta> = {
  low: {
    label: 'Low',
    color: '#10B981',
    bgClass: 'bg-emerald-500/15',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/35',
    dotColor: '#10B981',
  },
  moderate: {
    label: 'Moderate',
    color: '#FACC15',
    bgClass: 'bg-yellow-400/15',
    textClass: 'text-yellow-300',
    borderClass: 'border-yellow-400/35',
    dotColor: '#FACC15',
  },
  high: {
    label: 'High',
    color: '#F97316',
    bgClass: 'bg-orange-500/15',
    textClass: 'text-orange-300',
    borderClass: 'border-orange-500/35',
    dotColor: '#F97316',
  },
  severe: {
    label: 'Severe',
    color: '#EF4444',
    bgClass: 'bg-red-500/15',
    textClass: 'text-red-300',
    borderClass: 'border-red-500/35',
    dotColor: '#EF4444',
  },
  no_travel: {
    label: 'No Travel',
    color: '#991B1B',
    bgClass: 'bg-red-900/40',
    textClass: 'text-red-200',
    borderClass: 'border-red-600/60',
    dotColor: '#B91C1C',
  },
  unknown: {
    label: 'Unavailable',
    color: '#64748B',
    bgClass: 'bg-slate-500/15',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/35',
    dotColor: '#64748B',
  },
};

export function getRiskMeta(level: RiskLevelKey | undefined): RiskMeta {
  return RISK_META[level ?? 'unknown'] ?? RISK_META.unknown;
}

export function getGaugeStrokeColor(avgRisk: number | null, hasNoTravel: boolean): string {
  if (hasNoTravel) return '#B91C1C';
  if (avgRisk === null) return '#64748B';
  if (avgRisk >= 60) return '#EF4444';
  if (avgRisk >= 35) return '#F97316';
  if (avgRisk >= 15) return '#FACC15';
  return '#10B981';
}
