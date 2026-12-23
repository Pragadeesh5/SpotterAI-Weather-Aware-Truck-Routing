import { getGaugeStrokeColor } from '../utils/risk';

interface RiskGaugeProps {
  value: number | null;
  hasNoTravel?: boolean;
  size?: number;
}

export function RiskGauge({ value, hasNoTravel = false, size = 84 }: RiskGaugeProps) {
  const clamped = value === null ? 0 : Math.max(0, Math.min(100, value));
  const strokeColor = getGaugeStrokeColor(value, hasNoTravel);

  // Semi-arc gauge (220° sweep)
  const radius = 34;
  const cx = 44;
  const cy = 44;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 220 / 360;
  const arcLength = circumference * arcFraction;
  const dashOffset = arcLength * (1 - clamped / 100);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size * 0.85 }}
    >
      <svg viewBox="0 0 88 78" className="h-full w-full overflow-visible" aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.16)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          transform={`rotate(160 ${cx} ${cy})`}
        />
        {value !== null && (
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(160 ${cx} ${cy})`}
            style={{
              transition: 'stroke-dashoffset 0.55s ease, stroke 0.3s ease',
              filter: `drop-shadow(0 0 6px ${strokeColor}55)`,
            }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
        <span className="text-base font-bold leading-none text-white tabular-nums">
          {value === null ? '—' : `${Math.round(clamped)}%`}
        </span>
        <span className="mt-1 text-[9px] font-medium uppercase tracking-wider text-slate-400">
          Avg Risk
        </span>
      </div>
    </div>
  );
}
