import { STAGE_COLORS } from "@/lib/colors";
import type { SleepSession, SleepStageType } from "@/lib/data/types";
import { formatMinutes, formatTime } from "@/lib/format";

export const STAGE_LABELS: Record<SleepStageType, string> = {
  AWAKE: "Wach",
  REM: "REM",
  LIGHT: "Leicht",
  DEEP: "Tief",
  ASLEEP: "Schlafend",
  RESTLESS: "Unruhig",
};

/** Schlafverlauf: eine Zeile je Phase, Position und Farbe kodieren dasselbe. */
export function Hypnogram({ session, timeZone }: { session: SleepSession; timeZone: string }) {
  const start = Date.parse(session.startTime);
  const span = Date.parse(session.endTime) - start;
  const lanes: SleepStageType[] = session.hasStages
    ? ["AWAKE", "REM", "LIGHT", "DEEP"]
    : ["AWAKE", "RESTLESS", "ASLEEP"];
  const marks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div>
      <div className="space-y-1.5">
        {lanes.map((lane) => (
          <div key={lane} className="flex items-center gap-3">
            <span className="w-16 shrink-0 text-xs text-muted">{STAGE_LABELS[lane]}</span>
            <div className="relative h-8 flex-1 rounded-md bg-white/3">
              {session.stages
                .filter((s) => s.type === lane)
                .map((s) => {
                  const minutes = (Date.parse(s.end) - Date.parse(s.start)) / 60_000;
                  return (
                    <span
                      key={s.start}
                      title={`${STAGE_LABELS[lane]}: ${formatTime(s.start, timeZone)}–${formatTime(s.end, timeZone)} (${formatMinutes(minutes)})`}
                      className="absolute inset-y-0 min-w-0.5 rounded-sm hover:brightness-125"
                      style={{
                        left: `${((Date.parse(s.start) - start) / span) * 100}%`,
                        width: `${((minutes * 60_000) / span) * 100}%`,
                        background: STAGE_COLORS[lane],
                      }}
                    />
                  );
                })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 ml-19 flex justify-between text-xs text-muted tabular-nums">
        {marks.map((m) => (
          <span key={m} className={m === 0.25 || m === 0.75 ? "hidden sm:inline" : ""}>
            {formatTime(start + span * m, timeZone)}
          </span>
        ))}
      </div>
    </div>
  );
}
