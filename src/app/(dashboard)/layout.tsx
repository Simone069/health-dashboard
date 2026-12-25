import { Circle, FlaskConical, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { SyncButton } from "@/components/sync-button";
import type { ConnectionInfo } from "@/lib/data/types";
import { formatDateTime } from "@/lib/format";
import { getContext } from "@/lib/server/context";
import { STATUS, TONE_CLASS } from "@/lib/status";

export const dynamic = "force-dynamic";

/** Beim Öffnen wird automatisch synchronisiert, wenn die letzten Daten älter sind. */
const AUTO_SYNC_AFTER_MS = 30 * 60_000;

function shouldAutoSync(c: ConnectionInfo): boolean {
  const last = Math.max(Date.parse(c.lastSyncAt ?? "") || 0, Date.parse(c.lastRun?.startedAt ?? "") || 0);
  const newConnection = last < (Date.parse(c.connectedAt ?? "") || 0);
  return STATUS[c.state].canSync && (newConnection || Date.now() - last > AUTO_SYNC_AFTER_MS);
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, repo, timeZone } = await getContext();
  const connection = user ? await repo.connection() : null;
  const status = connection && STATUS[connection.state];

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col lg:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-line p-4 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:border-r lg:py-7">
        <p className="px-3 text-sm font-semibold tracking-tight lg:mb-3">Health Dashboard</p>
        <Nav />
        {connection && status && (
          <div className="flex items-center justify-between gap-3 px-3 lg:mt-auto lg:flex-col lg:items-start">
            <Link href="/connection" className="text-sm">
              <span className="flex items-center gap-2">
                <Circle size={9} fill="currentColor" className={TONE_CLASS[status.tone]} aria-hidden />
                {status.label}
              </span>
              <span className="mt-1 block text-xs text-faint">
                {connection.lastSyncAt ? `Stand ${formatDateTime(connection.lastSyncAt, timeZone)}` : "Noch keine Daten"}
              </span>
            </Link>
            {status.canSync && <SyncButton auto={shouldAutoSync(connection)} />}
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-7 lg:p-9">
        {!user && (
          <Banner icon={<FlaskConical size={18} className="shrink-0 text-warn" aria-hidden />}>
            <strong className="font-medium">Beispieldaten.</strong> Alle Werte sind erfunden und stammen nicht von deinem Google-Konto.
          </Banner>
        )}
        {connection && status && connection.state !== "connected" && (
          <Banner icon={<TriangleAlert size={18} className="shrink-0 text-warn" aria-hidden />}>
            <strong className="font-medium">{status.label}.</strong>{" "}
            {connection.lastError ?? "Verbinde dein Google-Konto, damit hier Daten erscheinen."}{" "}
            <Link href="/connection" className="underline underline-offset-2">Zur Verbindung</Link>
          </Banner>
        )}
        {children}
      </main>
    </div>
  );
}

function Banner({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl border border-warn/30 bg-warn/8 px-4 py-3 text-sm">
      {icon}
      <p>{children}</p>
    </div>
  );
}
