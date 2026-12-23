export function RouteAnalysisSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-[360px] w-full rounded-2xl border border-slate-800 bg-slate-900/70" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-44 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
          >
            <div className="h-4 w-24 rounded bg-slate-800" />
            <div className="mt-4 flex gap-4">
              <div className="h-8 w-16 rounded bg-slate-800" />
              <div className="h-8 w-16 rounded bg-slate-800" />
              <div className="h-8 w-16 rounded bg-slate-800" />
            </div>
            <div className="mt-6 h-12 w-full rounded bg-slate-800/80" />
          </div>
        ))}
      </div>
    </div>
  );
}
