export function ComingSoon({ title, phase, children }: { title: string; phase: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-32 text-center">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-3 text-muted">Ova stranica dolazi u {phase}.</p>
      {children}
    </div>
  );
}
