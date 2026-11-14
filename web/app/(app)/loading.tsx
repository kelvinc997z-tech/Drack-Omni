// Shown while a page's server data streams in. Mirrors the real page shape (header, metric row, table)
// so content lands where the skeleton was instead of jumping.
export default function Loading() {
  const bar = "rounded-sm bg-surface-3 motion-safe:animate-[skeleton_1.4s_ease-in-out_infinite]";
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Memuat data…</span>
      <div aria-hidden>
        <div className="mb-6 space-y-2">
          <div className={`h-7 w-48 ${bar}`} />
          <div className={`h-4 w-80 max-w-full ${bar}`} />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card space-y-2 px-4 py-3.5">
              <div className={`h-3 w-24 ${bar}`} />
              <div className={`h-6 w-32 ${bar}`} />
            </div>
          ))}
        </div>
        <div className="card mt-4">
          <div className="border-b border-border px-4 py-3"><div className={`h-4 w-40 ${bar}`} /></div>
          <div className="divide-y divide-border">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <div className={`size-9 shrink-0 ${bar}`} />
                <div className={`h-4 flex-1 ${bar}`} />
                <div className={`h-4 w-24 ${bar}`} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
