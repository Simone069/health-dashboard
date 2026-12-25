import { Check, Circle, X } from "lucide-react";
import type { Metadata } from "next";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { HEALTH_SCOPES } from "@/lib/google/oauth";
import { AUTH_ERRORS, NOTICES } from "@/lib/messages";
import { getContext } from "@/lib/server/context";
import { STATUS, TONE_CLASS } from "@/lib/status";

export const metadata: Metadata = { title: "Verbindung" };

const PERMISSIONS = [
  { scope: HEALTH_SCOPES.activity, label: "Aktivität und Fitness", detail: "Schritte, aktive Minuten, Training, VO₂max" },
  { scope: HEALTH_SCOPES.metrics, label: "Gesundheitswerte", detail: "Herzfrequenz, Ruhepuls, HRV, Atmung, SpO₂, Temperatur" },
  { scope: HEALTH_SCOPES.sleep, label: "Schlaf", detail: "Dauer, Phasen und Verlauf" },
];
const RUN_STATUS = { running: "Läuft", success: "Erfolgreich", partial: "Teilweise erfolgreich", failed: "Fehlgeschlagen" };
const TRIGGERS: Record<string, string> = { manual: "von Hand", visit: "beim Öffnen", cron: "automatisch" };

export default async function ConnectionPage({ searchParams }: PageProps<"/connection">) {
  const params = await searchParams;
  const { user, repo, timeZone } = await getContext();
  if (!user)
    return (
      <>
        <PageHeader title="Verbindung" subtitle="Google Health und Synchronisation" />
        <Card>
          <EmptyState title="Demo-Modus aktiv" hint="Es besteht keine Verbindung zu Google Health. Setze DEMO_MODE=false und richte Google Cloud und Supabase nach Anleitung im README ein." />
        </Card>
      </>
    );

  const c = await repo.connection();
  const status = STATUS[c.state];
  const error = typeof params.error === "string" ? (AUTH_ERRORS[params.error] ?? AUTH_ERRORS.google) : null;
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : null;
  const connected = c.state !== "not_connected";

  return (
    <>
      <PageHeader title="Verbindung" subtitle="Google Health und Synchronisation" />
      {error && <p role="alert" className="mb-4 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm">{notice}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="text-sm text-muted">Google Health API</h2>
          <p className="mt-2 flex items-center gap-2.5 text-xl font-semibold">
            <Circle size={11} fill="currentColor" className={TONE_CLASS[status.tone]} aria-hidden />
            {status.label}
          </p>
          <p className="mt-1 text-sm text-muted">
            {connected && c.connectedAt ? `${user.email}, verbunden seit ${formatDateTime(c.connectedAt, timeZone)}` : `Angemeldet als ${user.email}`}
          </p>
          {c.accessExpiresAt && c.state !== "reauth_required" && (
            <p className="mt-3 text-sm text-warn">
              Google hat den Zugriff befristet, voraussichtlich bis {formatDateTime(c.accessExpiresAt, timeZone)}. Danach musst du neu verbinden. Im README steht, wie
              du das vermeidest.
            </p>
          )}
          {c.lastError && <p className="mt-3 text-sm">{c.lastError}</p>}

          <p className="mt-6 text-sm text-muted">
            Das Dashboard liest diese Daten aus Google Health, um Übersichten und Verläufe zu zeigen. Es speichert sie in deiner
            Supabase-Datenbank und gibt sie nicht weiter.
          </p>
          <ul className="mt-4 space-y-3 text-sm">
            {PERMISSIONS.map((p) => {
              const granted = c.scopes.includes(p.scope);
              return (
                <li key={p.scope} className="flex gap-3">
                  {granted ? <Check size={17} className="mt-0.5 shrink-0 text-good" aria-label="Erteilt" /> : <X size={17} className="mt-0.5 shrink-0 text-faint" aria-label="Nicht erteilt" />}
                  <span>
                    {p.label}
                    <span className="block text-xs text-muted">{p.detail}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          {(!connected || status.needsReconnect) && (
            // Route Handler: normaler Link, damit Next.js ihn nicht vorab lädt.
            <a href="/api/auth/connect" className="mt-6 inline-block rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-page">
              {connected ? "Erneut verbinden" : "Google Health verbinden"}
            </a>
          )}
        </Card>

        <Card>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm text-muted">Synchronisation</h2>
              <p className="mt-2 text-xl font-semibold">{c.lastRun ? RUN_STATUS[c.lastRun.status] : "Noch nie ausgeführt"}</p>
              {c.lastRun && (
                <p className="mt-1 text-sm text-muted">
                  {formatDateTime(c.lastRun.startedAt, timeZone)}, {TRIGGERS[c.lastRun.trigger]}
                </p>
              )}
            </div>
          </div>
          {c.lastRun?.issues.length ? (
            <ul className="mt-5 space-y-3 text-sm">
              {c.lastRun.issues.map((i) => (
                <li key={`${i.step}-${i.code}`}>
                  <span className="font-medium">{i.step}</span> <code className="text-xs text-faint">{i.code}</code>
                  <span className="block text-muted">{i.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-5 text-sm text-muted">
            Neue Daten werden täglich automatisch geladen, ausserdem beim Öffnen des Dashboards, wenn der Stand älter als 30 Minuten ist.
          </p>
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="font-medium">Konto</h2>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          {connected && (
            <form action="/api/google/disconnect" method="post">
              <label className="flex items-center gap-2.5 text-sm text-muted">
                <input type="checkbox" name="deleteData" className="size-4 accent-steps" />
                Auch alle gespeicherten Gesundheitsdaten endgültig löschen
              </label>
              <button type="submit" className="mt-3 rounded-xl border border-bad/50 px-4 py-2 text-sm text-bad hover:bg-bad/10">
                Google Health trennen
              </button>
            </form>
          )}
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="rounded-xl bg-raised px-4 py-2 text-sm hover:bg-line">Abmelden</button>
          </form>
        </div>
      </Card>
    </>
  );
}
