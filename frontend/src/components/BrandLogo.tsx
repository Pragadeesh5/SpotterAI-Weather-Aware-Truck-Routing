export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-400/35">
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M14 3.5L23.5 23.5H18.7L14 13.2L9.3 23.5H4.5L14 3.5Z"
            fill="url(#spotterGrad)"
          />
          <circle cx="14" cy="19.8" r="2.1" fill="#34D399" />
          <defs>
            <linearGradient id="spotterGrad" x1="4.5" y1="3.5" x2="23.5" y2="23.5" gradientUnits="userSpaceOnUse">
              <stop stopColor="#34D399" />
              <stop offset="1" stopColor="#10B981" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="text-[17px] font-bold tracking-tight text-white">
            Spotter <span className="text-emerald-400">AI</span>
          </div>
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">
            Weather Routing
          </div>
        </div>
      )}
    </div>
  );
}
