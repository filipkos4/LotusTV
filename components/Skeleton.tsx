export function RailSkeleton({ count = 7 }: { count?: number }) {
  return (
    <section className="mx-auto max-w-[1600px] animate-pulse">
      <div className="mb-3 ml-4 h-6 w-48 rounded bg-surface-2 md:ml-10" />
      <div className="flex gap-3 overflow-hidden px-4 md:gap-4 md:px-10">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="aspect-[2/3] w-[34vw] max-w-[200px] shrink-0 rounded-xl bg-surface-2 sm:w-40 md:w-48" />
        ))}
      </div>
    </section>
  );
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-[60vh] bg-gradient-to-b from-surface to-bg" />
      <div className="mx-auto -mt-40 max-w-[1600px] space-y-4 px-4 md:px-10">
        <div className="h-12 w-2/3 max-w-xl rounded-lg bg-surface-2" />
        <div className="h-4 w-1/3 max-w-xs rounded bg-surface-2" />
        <div className="h-24 w-full max-w-3xl rounded-lg bg-surface-2" />
      </div>
    </div>
  );
}
