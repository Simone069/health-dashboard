export default function Loading() {
  return (
    <div role="status" aria-label="Daten werden geladen" className="animate-pulse">
      <div className="mb-6 h-10 w-48 rounded-lg bg-surface" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-44 rounded-[22px] bg-surface" />
        ))}
      </div>
    </div>
  );
}
