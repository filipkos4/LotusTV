"use client";

// Gradivni blokovi za Postavke (stil iOS postavki)

export function Group({ title, footer, children }: { title?: string; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-7 first:mt-0">
      {title && <h3 className="mb-1.5 px-4 text-[13px] font-medium uppercase tracking-wide text-fg/45">{title}</h3>}
      <div className="overflow-hidden rounded-[1.25rem] bg-[#1c1c1f] ring-1 ring-white/[.06]">{children}</div>
      {footer && <p className="mt-2 px-4 text-xs leading-relaxed text-muted">{footer}</p>}
    </section>
  );
}

export function Row({ label, desc, children, stack }: { label: React.ReactNode; desc?: React.ReactNode; children?: React.ReactNode; stack?: boolean }) {
  return (
    <div className={`border-b border-white/[.07] px-4 py-3 last:border-0 ${stack ? "space-y-3" : "flex items-center gap-4"}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[16px]">{label}</p>
        {desc && <p className="mt-0.5 text-[13px] leading-snug text-fg/45">{desc}</p>}
      </div>
      {children && <div className={stack ? "" : "shrink-0"}>{children}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[31px] w-[51px] rounded-full transition-colors ${checked ? "bg-[#34c759]" : "bg-white/15"}`}
    >
      <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-md transition-all ${checked ? "left-[22px]" : "left-[2px]"}`} />
    </button>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-full rounded-xl bg-black/40 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className={`flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition ${o.value === value ? "bg-white/15 font-semibold shadow" : "text-muted hover:text-fg"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string; desc?: string }[]; onChange: (v: T) => void }) {
  return (
    <>
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          className="flex w-full items-center gap-3 border-b border-white/5 px-4 py-3.5 text-left last:border-0 active:bg-white/5"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{o.label}</span>
            {o.desc && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.desc}</span>}
          </span>
          <span className={`text-lg text-accent ${o.value === value ? "" : "invisible"}`}>✓</span>
        </button>
      ))}
    </>
  );
}

export function Slider({ value, min, max, step, onChange, format }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[var(--color-accent)]"
      />
      <span className="w-16 text-right text-sm tabular-nums text-muted">{format(value)}</span>
    </div>
  );
}

export function Swatches({ value, options, onChange }: { value: string; options: { name: string; value: string }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          title={o.name}
          aria-label={o.name}
          className={`h-9 w-9 rounded-full ring-offset-2 ring-offset-surface transition ${o.value === value ? "scale-110 ring-2 ring-white" : "ring-1 ring-white/20"}`}
          style={{ background: o.value }}
        />
      ))}
    </div>
  );
}

export function Button({ onClick, children, danger }: { onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`w-full border-b border-white/5 px-4 py-3.5 text-left font-medium last:border-0 active:bg-white/5 hover:bg-white/5 ${danger ? "text-accent-soft" : "text-sky-400"}`}>
      {children}
    </button>
  );
}
