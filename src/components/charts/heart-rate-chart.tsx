"use client";

import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { COLORS } from "@/lib/colors";
import type { HeartRateBucket } from "@/lib/data/types";
import { formatTime } from "@/lib/format";
import { ChartTooltip } from "./tooltip";

type Point = { t: number; avg: number | null; band: [number, number] | null };

/** Herzfrequenz über die Zeit: Linie = Mittelwert, Fläche = Minimum bis Maximum des Intervalls. */
export function HeartRateChart({
  buckets,
  from,
  to,
  windowSeconds,
  timeZone,
  height = 240,
}: {
  buckets: HeartRateBucket[];
  from: string;
  to: string;
  windowSeconds: number;
  timeZone: string;
  height?: number;
}) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const step = windowSeconds * 1000;

  // Messlücken von mehr als drei Intervallen als Unterbruch zeichnen, nicht verbinden.
  const points: Point[] = [];
  for (const b of buckets) {
    const t = Date.parse(b.time);
    const prev = points.at(-1);
    if (prev && t - prev.t > step * 3) points.push({ t: prev.t + step, avg: null, band: null });
    points.push({ t, avg: b.avg, band: b.min !== null && b.max !== null ? [b.min, b.max] : null });
  }

  const span = end - start;
  const minutes = [5, 10, 15, 30, 60, 180, 240].find((m) => span / (m * 60_000) <= 8) ?? 240;
  const ticks: number[] = [];
  for (let t = start; t <= end; t += minutes * 60_000) ticks.push(t);

  // Gleichmässige Achse auf runden Werten.
  const values = points.flatMap((p) => (p.band ? p.band : p.avg !== null ? [p.avg] : []));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const bpmStep = high - low > 80 ? 40 : 20;
  const yTicks: number[] = [];
  for (let v = Math.floor(low / bpmStep) * bpmStep; v < high + bpmStep; v += bpmStep) yTicks.push(v);

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke={COLORS.grid} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[start, end]}
            ticks={ticks}
            tickFormatter={(t: number) => formatTime(t, timeZone)}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: COLORS.grid }}
            tickMargin={8}
          />
          <YAxis
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={40}
            ticks={yTicks}
            domain={[yTicks[0], yTicks[yTicks.length - 1]]}
          />
          <Tooltip
            cursor={{ stroke: COLORS.axis, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as Point | undefined;
              if (!active || !p || p.avg === null) return null;
              return (
                <ChartTooltip
                  title={`${formatTime(p.t, timeZone)} Uhr`}
                  rows={[{ label: "Durchschnitt", value: `${Math.round(p.avg)} bpm`, color: COLORS.heart }]}
                  footer={p.band ? `Bereich ${Math.round(p.band[0])}–${Math.round(p.band[1])} bpm` : undefined}
                />
              );
            }}
          />
          <Area dataKey="band" stroke="none" fill={COLORS.heart} fillOpacity={0.14} isAnimationActive={false} activeDot={false} connectNulls={false} />
          <Line
            dataKey="avg"
            type="monotone"
            stroke={COLORS.heart}
            strokeWidth={2}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
            activeDot={{ r: 5, stroke: COLORS.surface, strokeWidth: 2 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
