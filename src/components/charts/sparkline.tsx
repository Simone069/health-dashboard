/** Kleine Trendlinie ohne Achsen. Fehlende Tage unterbrechen die Linie. */
export function Sparkline({
  values,
  color,
  label,
}: {
  values: (number | null)[];
  color: string;
  label: string;
}) {
  const present = values.filter((v): v is number => v !== null);
  if (!present.length) return null;
  const [w, h, pad] = [320, 36, 5];
  const min = Math.min(...present);
  const span = Math.max(...present) - min || 1;
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (w - 2 * pad);
  const y = (v: number) => h - pad - ((v - min) / span) * (h - 2 * pad);

  const segments: string[] = [];
  let run: string[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (run.length) segments.push(run.join(" "));
      run = [];
    } else run.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (run.length) segments.push(run.join(" "));
  const last = values.findLastIndex((v) => v !== null);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={label}>
      {segments.map((points) => (
        <polyline
          key={points}
          points={points}
          fill="none"
          stroke={color}
          strokeOpacity={0.55}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <circle cx={x(last)} cy={y(values[last] as number)} r={4} fill={color} stroke="var(--color-surface)" strokeWidth={2} />
    </svg>
  );
}
