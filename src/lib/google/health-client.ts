import { addDays, diffDays } from "@/lib/dates";
import type { DataPoint, GDate, RollupPoint } from "./health-types";

const BASE = "https://health.googleapis.com/v4/users/me";

export class HealthApiError extends Error {
  constructor(
    readonly httpStatus: number,
    /** google.rpc.Code, z. B. PERMISSION_DENIED */
    readonly status: string,
    /** google.rpc.ErrorInfo.reason, z. B. ACCOUNT_NOT_LINKED oder SERVICE_DISABLED */
    readonly reason: string | null,
    message: string,
  ) {
    super(message);
    this.name = "HealthApiError";
  }
}

/** Google-Standardfehler: { error: { code, status, message, details: [{ reason }] } } */
export function parseApiError(httpStatus: number, body: unknown): HealthApiError {
  const error = (body as { error?: { status?: string; message?: string; details?: { reason?: string }[] } } | null)?.error;
  const reason = error?.details?.find((d) => typeof d.reason === "string")?.reason ?? null;
  return new HealthApiError(httpStatus, error?.status ?? `HTTP_${httpStatus}`, reason, error?.message ?? "Unbekannter Fehler");
}

/** Datentypen, die laut API höchstens 14 statt 90 Tage pro Rollup-Anfrage erlauben. */
const SHORT_RANGE = new Set(["heart-rate", "active-minutes", "total-calories"]);

const toGDate = (date: string): GDate => {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
};

export type HealthClient = ReturnType<typeof healthClient>;

/**
 * Schlanker Client für die benötigten Methoden. Anfragen laufen nacheinander mit Mindestabstand:
 * Google erlaubt nicht verifizierten Apps 2.5 Anfragen pro Sekunde und Person
 * (https://developers.google.com/health/rate-limits).
 */
export function healthClient(getToken: (forceRefresh?: boolean) => Promise<string>, minGapMs = 420) {
  let nextSlot = 0;

  async function request<T>(path: string, init?: { method: "POST"; body: object }): Promise<T> {
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const wait = nextSlot - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      nextSlot = Date.now() + minGapMs;

      const token = await getToken();
      let res: Response;
      try {
        res = await fetch(`${BASE}${path}`, {
          method: init?.method ?? "GET",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
          body: init ? JSON.stringify(init.body) : undefined,
          cache: "no-store",
          signal: AbortSignal.timeout(30_000),
        });
      } catch (e) {
        if (attempt < 2) {
          await backoff(attempt);
          continue;
        }
        throw new HealthApiError(0, "NETWORK", null, e instanceof Error ? e.message : "Netzwerkfehler");
      }
      if (res.ok) return (await res.json()) as T;
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        await getToken(true);
        continue;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await backoff(attempt, Number(res.headers.get("retry-after")));
        continue;
      }
      throw parseApiError(res.status, await res.json().catch(() => null));
    }
  }

  return {
    /** GET /v4/users/me/identity, scheitert mit ACCOUNT_NOT_LINKED ohne Google-Health-Profil */
    identity: () => request<{ healthUserId?: string }>("/identity"),

    /** GET /v4/users/me/dataTypes/{type}/dataPoints:reconcile, alle Quellen zu einem Datenstrom vereint */
    async reconcile(type: string, filter: string, pageSize?: number): Promise<DataPoint[]> {
      const points: DataPoint[] = [];
      let pageToken: string | undefined;
      do {
        const query = new URLSearchParams({ filter });
        if (pageSize) query.set("pageSize", String(pageSize));
        if (pageToken) query.set("pageToken", pageToken);
        const page = await request<{ dataPoints?: DataPoint[]; nextPageToken?: string }>(
          `/dataTypes/${type}/dataPoints:reconcile?${query}`,
        );
        points.push(...(page.dataPoints ?? []));
        pageToken = page.nextPageToken || undefined;
      } while (pageToken);
      return points;
    },

    /** GET /v4/users/me/dataTypes/{type}/dataPoints, neueste zuerst; nur die erste Seite */
    async newest(type: string, filter: string, pageSize: number): Promise<DataPoint[]> {
      const query = new URLSearchParams({ filter, pageSize: String(pageSize) });
      return (await request<{ dataPoints?: DataPoint[] }>(`/dataTypes/${type}/dataPoints?${query}`)).dataPoints ?? [];
    },

    /** POST .../dataPoints:dailyRollUp für die lokalen Tage von `from` bis `to` (inklusiv) */
    async dailyRollUp(type: string, from: string, to: string): Promise<RollupPoint[]> {
      const max = SHORT_RANGE.has(type) ? 14 : 90;
      const points: RollupPoint[] = [];
      for (let start = from; diffDays(start, to) >= 0; start = addDays(start, max)) {
        const last = addDays(start, max - 1);
        const end = addDays(last < to ? last : to, 1); // Ende ist exklusiv
        let pageToken: string | undefined;
        do {
          const page = await request<{ rollupDataPoints?: RollupPoint[]; nextPageToken?: string }>(
            `/dataTypes/${type}/dataPoints:dailyRollUp`,
            {
              method: "POST",
              body: {
                range: { start: { date: toGDate(start) }, end: { date: toGDate(end) } },
                windowSizeDays: 1,
                ...(pageToken && { pageToken }),
              },
            },
          );
          points.push(...(page.rollupDataPoints ?? []));
          pageToken = page.nextPageToken || undefined;
        } while (pageToken);
      }
      return points;
    },

    /** POST .../dataPoints:rollUp für einen Zeitraum von höchstens 14 Tagen */
    async rollUp(type: string, startTime: string, endTime: string, windowSeconds: number): Promise<RollupPoint[]> {
      const points: RollupPoint[] = [];
      let pageToken: string | undefined;
      do {
        const page = await request<{ rollupDataPoints?: RollupPoint[]; nextPageToken?: string }>(
          `/dataTypes/${type}/dataPoints:rollUp`,
          {
            method: "POST",
            body: { range: { startTime, endTime }, windowSize: `${windowSeconds}s`, pageSize: 10_000, ...(pageToken && { pageToken }) },
          },
        );
        points.push(...(page.rollupDataPoints ?? []));
        pageToken = page.nextPageToken || undefined;
      } while (pageToken);
      return points;
    },
  };
}

function backoff(attempt: number, retryAfterSeconds?: number) {
  const ms = retryAfterSeconds && retryAfterSeconds > 0 ? Math.min(retryAfterSeconds, 30) * 1000 : 800 * 2 ** attempt + Math.random() * 300;
  return new Promise((r) => setTimeout(r, ms));
}
