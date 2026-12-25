"use client";

import {
  Bar,
  BarStack,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COLORS } from "@/lib/colors";
import { formatDay, formatValue, type ValueFormat } from "@/lib/format";
import { ChartTooltip } from "./tooltip";

/** `muted`: dünne Hintergrundlinie, z. B. Tageswerte hinter einem gleitenden Schnitt. */
export type Series = { key: string; label: string; color: string; muted?: boolean };
export type Row = { date: string } & Record<string, number | null | string>;

const TICKS: Record<ValueFormat, (v: number) => string> = {
  int: (v) => (v >= 10_000 ? `${Math.round(v / 100) / 10}k` : formatValue(v, "int")),
  decimal1: (v) => String(Math.round(v * 10) / 10),
  signed1: (v) => formatValue(v, "signed1"),
  hours: (v) => `${Math.round((v / 60) * 10) / 10} h`,
  minutes: (v) => String(Math.round(v)),
  km: (v) => String(v / 1000),
};

/** Stundenachsen auf ganze Stunden legen statt auf krumme Minutenwerte. */
function hourTicks(data: Row[], series: Series[]): number[] {
  const top = Math.max(60, ...data.map((d) => series.reduce((a, s) => a + (Number(d[s.key]) || 0), 0)));
  const hours = Math.ceil(top / 60);
  const step = hours > 8 ? 4 : hours > 4 ? 2 : 1;
  return Array.from({ length: Math.ceil(hours / step) + 1 }, (_, i) => i * step * 60);
}

export function TrendChart({
  data,
  series,
  kind,
  format,
  reference,
  dateLabel = "Tag",
  height = 240,
  connect = false,
}: {
  data: Row[];
  series: Series[];
  kind: "line" | "bar";
  format: ValueFormat;
  reference?: { value: number; label: string };
  dateLabel?: "Tag" | "Woche" | "Monat";
  height?: number;
  /** Verbindet Messungen über Tage ohne Wert hinweg, z. B. beim Gewicht. */
  connect?: boolean;
}) {
  const ticks = format === "hours" && kind === "bar" ? hourTicks(data, series) : undefined;
  const label = (date: string) =>
    dateLabel === "Monat"
      ? new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date))
      : dateLabel === "Woche"
        ? `Woche ab ${formatDay(date)}`
        : formatDay(date, "weekday");
  const tick = (date: string) =>
    dateLabel === "Monat"
      ? new Intl.DateTimeFormat("de-CH", { month: "short", timeZone: "UTC" }).format(new Date(date))
      : formatDay(date);

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: reference ? 58 : 18, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke={COLORS.grid} />
          <XAxis
            dataKey="date"
            tickFormatter={tick}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: COLORS.grid }}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            tickFormatter={TICKS[format]}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={46}
            ticks={ticks}
            allowDecimals={format === "decimal1" || format === "signed1"}
            domain={ticks ? [0, ticks[ticks.length - 1]] : kind === "bar" ? [0, "auto"] : ["auto", "auto"]}
          />
          <Tooltip
            cursor={kind === "bar" ? { fill: "rgba(255,255,255,0.04)" } : { stroke: COLORS.axis, strokeWidth: 1 }}
            content={({ active, payload, label: date }) =>
              active && payload?.length ? (
                <ChartTooltip
                  title={label(String(date))}
                  rows={series.map((s) => ({
                    label: s.label,
                    color: s.color,
                    value: formatValue((payload[0].payload as Row)[s.key] as number | null, format),
                  }))}
                  footer={reference && `${reference.label}: ${formatValue(reference.value, format)}`}
                />
              ) : null
            }
          />
          {kind === "bar" ? (
            <BarStack radius={[4, 4, 0, 0]}>
              {series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  stroke={series.length > 1 ? COLORS.surface : undefined}
                  strokeWidth={series.length > 1 ? 1 : 0}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              ))}
            </BarStack>
          ) : (
            series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                type="monotone"
                stroke={s.color}
                strokeWidth={s.muted ? 1 : 2}
                strokeOpacity={s.muted ? 0.45 : 1}
                strokeLinecap="round"
                connectNulls={connect}
                isAnimationActive={false}
                activeDot={s.muted ? false : { r: 5, stroke: COLORS.surface, strokeWidth: 2 }}
                dot={({ cx, cy, index }) => {
                  // Einzelne Messwerte zwischen zwei Lücken wären sonst unsichtbar.
                  const at = (n: number) => data[n]?.[s.key] ?? null;
                  const lonely = at(index) !== null && at(index - 1) === null && at(index + 1) === null;
                  return lonely ? (
                    <circle key={index} cx={cx} cy={cy} r={4} fill={s.color} />
                  ) : (
                    <g key={index} />
                  );
                }}
              />
            ))
          )}
          {reference && (
            <ReferenceLine
              y={reference.value}
              stroke={COLORS.axis}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
              label={{
                value: `${reference.label} ${TICKS[format](reference.value)}`,
                position: "right",
                fill: COLORS.axis,
                fontSize: 12,
              }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
