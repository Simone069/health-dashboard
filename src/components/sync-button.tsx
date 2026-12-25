"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConnectionInfo } from "@/lib/data/types";

type Phase = { kind: "idle" } | { kind: "running" } | { kind: "error"; message: string };

/** Startet die Synchronisation, bei `auto` direkt beim Öffnen der Seite. */
export function SyncButton({ auto }: { auto?: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const started = useRef(false);

  const run = useCallback(
    async (trigger: "manual" | "visit") => {
      setPhase({ kind: "running" });
      try {
        const res = await fetch(`/api/sync?trigger=${trigger}`, { method: "POST" });
        const body = await res.json().catch(() => ({}));
        if (body.status === "already_running") await waitForRun();
        else if (!res.ok) throw new Error(body.error ?? "Synchronisation nicht möglich.");
        setPhase(body.status === "failed" ? { kind: "error", message: body.issues?.[0]?.message ?? "Synchronisation fehlgeschlagen." } : { kind: "idle" });
      } catch (e) {
        setPhase({ kind: "error", message: e instanceof TypeError ? "Server nicht erreichbar." : (e as Error).message });
      }
      router.refresh();
    },
    [router],
  );

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    void run("visit");
  }, [auto, run]);

  const running = phase.kind === "running";
  return (
    <div>
      <button
        type="button"
        onClick={() => run("manual")}
        disabled={running}
        className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2 text-sm transition-colors hover:bg-line disabled:text-muted"
      >
        <RefreshCw size={15} className={running ? "animate-spin" : ""} aria-hidden />
        {running ? "Synchronisiert…" : "Synchronisieren"}
      </button>
      <p role="status" className="mt-2 text-xs text-bad empty:hidden">
        {phase.kind === "error" ? phase.message : ""}
      </p>
    </div>
  );
}

async function waitForRun() {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch("/api/status");
    if (!res.ok) return;
    const info = (await res.json()) as ConnectionInfo;
    if (info.lastRun?.status !== "running") return;
  }
}
