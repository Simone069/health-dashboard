"use client";

import { TriangleAlert } from "lucide-react";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[22px] bg-surface px-6 py-16 text-center">
      <TriangleAlert className="text-warn" aria-hidden />
      <h1 className="text-lg font-semibold">Daten konnten nicht geladen werden</h1>
      <p className="max-w-md text-sm text-muted">
        Die Datenbank hat nicht geantwortet oder ist noch nicht eingerichtet. Details stehen im Server-Log.
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-2">
        Erneut versuchen
      </button>
    </div>
  );
}
