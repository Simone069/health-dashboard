import { FlaskConical } from "lucide-react";
import { Nav } from "@/components/nav";
import { getContext } from "@/lib/server/context";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await getContext();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col lg:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-line p-4 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:border-r lg:py-7">
        <p className="px-3 text-sm font-semibold tracking-tight lg:mb-3">Health Dashboard</p>
        <Nav />
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-7 lg:p-9">
        <DemoBanner />
        {children}
      </main>
    </div>
  );
}

function DemoBanner() {
  return (
    <p className="mb-6 flex items-center gap-3 rounded-xl border border-warn/30 bg-warn/8 px-4 py-3 text-sm">
      <FlaskConical size={18} className="shrink-0 text-warn" aria-hidden />
      <span>
        <strong className="font-medium">Beispieldaten.</strong> Alle Werte sind erfunden und stammen nicht von deinem
        Google-Konto.
      </span>
    </p>
  );
}
