import { describe, expect, it } from "vitest";
import { activeMinutes, averages, comparePeriods, fillDays, groupByPeriod, mainSleepByDate, rollingMean, type DayPoint } from "@/lib/data/aggregate";
import { EMPTY_DAY, type SleepSession } from "@/lib/data/types";
import { addDays, eachDay, localDate, startOfDay, weekStart } from "@/lib/dates";
import { formatMinutes, formatPace, formatValue } from "@/lib/format";

const TZ = "Europe/Zurich";
const point = (date: string, steps: number | null): DayPoint => ({ date, steps, activeMinutes: null, sleep: null, restingHr: null, hrv: null });

describe("Datum", () => {
  it("findet den Tagesbeginn auch bei Zeitumstellung", () => {
    expect(startOfDay("2026-12-25", TZ).toISOString()).toBe("2026-12-24T23:00:00.000Z");
    expect(startOfDay("2026-03-29", TZ).toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfDay("2026-03-30", TZ).toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect(startOfDay("2026-10-26", TZ).toISOString()).toBe("2026-10-25T23:00:00.000Z");
  });
  it("rechnet mit Kalendertagen", () => {
    expect(localDate("2026-12-24T23:30:00Z", TZ)).toBe("2026-12-25");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(eachDay("2026-12-30", "2027-01-01")).toHaveLength(3);
  });
});

describe("Auswertung", () => {
  it("erfindet für fehlende Tage keine Werte", () => {
    const days = fillDays([{ date: "2026-01-02", ...EMPTY_DAY, steps: 5 }], "2026-01-01", "2026-01-03");
    expect(days.map((d) => d.steps)).toEqual([null, 5, null]);
    expect(activeMinutes(days[0])).toBeNull();
    expect(averages([point("2026-01-01", null)]).steps).toBeNull();
  });
  it("mittelt nur über Tage mit Daten", () => {
    const rows = [point("2026-12-21", 100), point("2026-12-22", null), point("2026-12-23", 300), point("2026-12-28", 50)];
    expect(groupByPeriod(rows, "week").map((g) => [g.date, g.steps])).toEqual([["2026-12-21", 200], ["2026-12-28", 50]]);
  });
  it("vergleicht gleich lange, angrenzende Zeiträume", () => {
    const rows = eachDay("2026-01-01", "2026-01-14").map((d, i) => point(d, i < 7 ? 100 : 150));
    const steps = comparePeriods(rows, "2026-01-14", 7)[0];
    expect(steps).toMatchObject({ current: 150, previous: 100, currentDays: 7, previousDays: 7, changePct: 50 });
    expect(comparePeriods(rows, "2026-01-07", 7)[0].changePct).toBeNull();
  });
  it("glättet erst ab vier Werten", () => {
    expect(rollingMean([1, 1, 1, 5, null])).toEqual([null, null, null, 2, 2]);
  });
  it("bevorzugt den von Google markierten Hauptschlaf", () => {
    const s = (id: string, isMain: boolean, minutesAsleep: number, isNap = false) => ({ id, localDate: "2026-01-01", isMain, isNap, minutesAsleep }) as SleepSession;
    expect(mainSleepByDate([s("a", false, 500), s("b", true, 400), s("c", false, 600, true)]).get("2026-01-01")?.id).toBe("b");
  });
});

describe("Formatierung", () => {
  it("stellt fehlende Werte als Strich dar", () => {
    expect(formatValue(null, "int")).toBe("–");
    expect(formatMinutes(452)).toBe("7 h 32 min");
    expect(formatPace("run", 10_000, 3000)).toBe("5:00 min/km");
    expect(formatPace("swim", 1000, 1200)).toBe("2:00 min/100 m");
    expect(formatPace("run", null, 3000)).toBeNull();
  });
});
