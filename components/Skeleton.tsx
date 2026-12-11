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

/** Kostur stranice serije: velika slika, naslov, gumbi i redovi epizoda */
export function DramaSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-[64svh] min-h-[440px] bg-gradient-to-b from-surface-2 via-surface to-bg md:h-[80vh]" />
      <div className="mx-auto -mt-52 flex max-w-xl flex-col items-center gap-3 px-5 md:-mt-[22rem] md:max-w-[1600px] md:items-start md:px-10">
        <div className="h-11 w-3/4 max-w-md rounded-xl bg-white/10" />
        <div className="h-4 w-1/3 max-w-[180px] rounded bg-white/[.07]" />
        <div className="h-4 w-2/3 max-w-xs rounded bg-white/[.07]" />
        <div className="mt-3 h-[52px] w-full rounded-full bg-white/15 sm:w-64" />
        <div className="flex gap-2.5"><div className="h-12 w-40 rounded-full bg-white/[.08]" /><div className="h-12 w-32 rounded-full bg-white/[.08]" /></div>
      </div>
      <div className="mx-auto mt-10 max-w-[1600px] space-y-4 px-4 md:px-10">
        <div className="flex gap-6"><div className="h-6 w-20 rounded bg-white/10" /><div className="h-6 w-20 rounded bg-white/[.06]" /><div className="h-6 w-20 rounded bg-white/[.06]" /></div>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex gap-3.5">
            <div className="aspect-video w-[42%] shrink-0 rounded-xl bg-white/[.07] sm:w-60" />
            <div className="flex-1 space-y-2 py-1"><div className="h-4 w-4/5 rounded bg-white/10" /><div className="h-3 w-1/3 rounded bg-white/[.06]" /><div className="h-3 w-full rounded bg-white/[.06]" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Kostur početne: hero + redovi */
export function HomeSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="relative h-[88svh] min-h-[520px] bg-gradient-to-b from-surface-2 via-surface to-bg md:h-[88vh]">
        <div className="absolute inset-x-0 bottom-24 flex flex-col items-center gap-3 px-6 md:items-start md:px-10">
          <div className="h-12 w-2/3 max-w-md rounded-xl bg-white/10" />
          <div className="h-4 w-1/2 max-w-xs rounded bg-white/[.07]" />
          <div className="mt-3 flex gap-3"><div className="h-12 w-36 rounded-full bg-white/15" /><div className="h-12 w-32 rounded-full bg-white/[.08]" /></div>
        </div>
      </div>
      <div className="-mt-6 space-y-10"><RailSkeleton /><RailSkeleton /></div>
    </div>
  );
}
