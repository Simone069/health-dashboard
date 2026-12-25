import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { healthClient } from "@/lib/google/health-client";
import { mapDaily, mapDailyRollup, mapExercise, mapSleep } from "@/lib/google/mapping";
import { createFlow, readIdToken } from "@/lib/google/oauth";
import { describeError } from "@/lib/google/connection";
import { open, seal } from "@/lib/server/crypto";

const key = (n: number) => Buffer.alloc(32, n).toString("base64");

beforeEach(() => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", key(1));
  vi.stubEnv("SESSION_SECRET", key(2));
  vi.stubEnv("GOOGLE_CLIENT_ID", "cid");
  vi.stubEnv("APP_URL", "https://health.example");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Verschlüsselung", () => {
  it("öffnet nur mit gleichem Schlüssel und Kontext", () => {
    const sealed = seal("token", "TOKEN_ENCRYPTION_KEY", "refresh:a");
    expect(sealed).not.toContain("token");
    expect(open(sealed, "TOKEN_ENCRYPTION_KEY", "refresh:a")).toBe("token");
    expect(() => open(sealed, "TOKEN_ENCRYPTION_KEY", "refresh:b")).toThrow();
    expect(() => open(sealed, "SESSION_SECRET", "refresh:a")).toThrow();
    const raw = Buffer.from(sealed.slice(3), "base64url");
    raw[raw.length - 1] ^= 1;
    expect(() => open(`v1.${raw.toString("base64url")}`, "TOKEN_ENCRYPTION_KEY", "refresh:a")).toThrow();
  });
});

describe("OAuth", () => {
  it("verwendet PKCE, state und nonce; offline nur beim Verbinden", () => {
    const login = new URL(createFlow("login").url).searchParams;
    expect(login.get("scope")).toBe("openid email");
    expect(login.has("access_type")).toBe(false);
    const connect = new URL(createFlow("connect", "u").url).searchParams;
    expect(connect.get("access_type")).toBe("offline");
    expect(connect.get("code_challenge_method")).toBe("S256");
    expect(connect.get("redirect_uri")).toBe("https://health.example/api/auth/callback");
    expect(connect.get("scope")).toContain("googlehealth.sleep.readonly");
  });
  it("weist fremde oder unbestätigte ID-Tokens ab", () => {
    const base = { iss: "https://accounts.google.com", aud: "cid", exp: Date.now() / 1000 + 60, nonce: "n", sub: "1", email: "a@b.c", email_verified: true };
    const token = (c: object) => `x.${Buffer.from(JSON.stringify({ ...base, ...c })).toString("base64url")}.x`;
    expect(readIdToken(token({}), "n")).toEqual({ sub: "1", email: "a@b.c" });
    for (const c of [{ aud: "andere" }, { iss: "https://evil" }, { exp: 1 }, { nonce: "x" }, { email_verified: false }])
      expect(() => readIdToken(token(c), "n")).toThrow();
    expect(() => readIdToken(undefined, "n")).toThrow();
  });
});

describe("Health-Client", () => {
  const token = async () => "t";
  const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });

  it("teilt lange Zeiträume lückenlos auf", async () => {
    const bodies: { range: { start: { date: object }; end: { date: object } } }[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => (bodies.push(JSON.parse(init.body as string)), reply({})));
    await healthClient(token, 0).dailyRollUp("heart-rate", "2026-01-01", "2026-01-20");
    expect(bodies.map((b) => [b.range.start.date, b.range.end.date])).toEqual([
      [{ year: 2026, month: 1, day: 1 }, { year: 2026, month: 1, day: 15 }],
      [{ year: 2026, month: 1, day: 15 }, { year: 2026, month: 1, day: 21 }],
    ]);
  });
  it("erneuert das Token bei 401 genau einmal", async () => {
    const refresh = vi.fn(token);
    vi.stubGlobal("fetch", async () => reply({ error: { status: "UNAUTHENTICATED" } }, 401));
    await expect(healthClient(refresh, 0).identity()).rejects.toMatchObject({ httpStatus: 401 });
    expect(refresh.mock.calls.filter((c) => (c as unknown[])[0] === true)).toHaveLength(1);
  });
  it("erkennt ACCOUNT_NOT_LINKED", async () => {
    vi.stubGlobal("fetch", async () => reply({ error: { status: "FAILED_PRECONDITION", message: "x", details: [{ reason: "ACCOUNT_NOT_LINKED" }] } }, 400));
    const error = await healthClient(token, 0).identity().catch((e) => e);
    expect(describeError(error)).toMatchObject({ state: "account_not_linked", fatal: true });
  });
});

describe("Zuordnung der API-Felder", () => {
  const date = { year: 2026, month: 1, day: 2 };
  it("lässt fehlende Werte leer", () => {
    expect(mapDailyRollup("steps", [{ civilStartTime: { date } }])).toEqual([]);
    expect(mapDailyRollup("heart-rate", [{ civilStartTime: { date }, heartRate: {} }])).toEqual([]);
    expect(mapDailyRollup("steps", [{ civilStartTime: { date }, steps: {} }])).toEqual([{ date: "2026-01-02", steps: 0 }]);
    expect(mapDaily("daily-heart-rate-variability", [{ dailyHeartRateVariability: { date, averageHeartRateVariabilityMilliseconds: 41.5 } }])).toEqual([
      { date: "2026-01-02", hrv_ms: 41.5, hrv_deep_ms: null },
    ]);
  });
  it("rechnet Einheiten um und liest die ID", () => {
    const row = mapExercise(
      {
        dataPointName: "users/me/dataTypes/exercise/dataPoints/42",
        exercise: {
          interval: { startTime: "2026-01-01T23:30:00Z", endTime: "2026-01-02T00:30:00Z" },
          exerciseType: "TRAIL_RUN",
          activeDuration: "3000.4s",
          metricsSummary: { distanceMillimeters: 9_500_000, averageHeartRateBeatsPerMinute: "150" },
        },
      },
      "Europe/Zurich",
    );
    expect(row).toMatchObject({ id: "42", category: "run", local_date: "2026-01-02", active_seconds: 3000, distance_m: 9500, avg_hr: 150, calories_kcal: null, zone_peak_s: null });
  });
  it("erfindet für CLASSIC-Schlaf keine Phasen", () => {
    const row = mapSleep(
      { sleep: { type: "CLASSIC", interval: { startTime: "2026-01-01T22:00:00Z", endTime: "2026-01-02T05:00:00Z" }, summary: { minutesAsleep: "400", stagesSummary: [{ type: "ASLEEP", minutes: "400" }] } } },
      "Europe/Zurich",
    );
    expect(row).toMatchObject({ local_date: "2026-01-02", has_stages: false, minutes_asleep: 400, minutes_deep: null, minutes_rem: null });
  });
});
