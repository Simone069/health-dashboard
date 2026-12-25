import type { ConnectionState } from "./data/types";

export const STATUS: Record<ConnectionState, { label: string; tone: "good" | "warn" | "bad" | "idle"; canSync: boolean; needsReconnect: boolean }> = {
  not_connected: { label: "Nicht verbunden", tone: "idle", canSync: false, needsReconnect: false },
  connected: { label: "Verbunden", tone: "good", canSync: true, needsReconnect: false },
  missing_scope: { label: "Berechtigung fehlt", tone: "warn", canSync: true, needsReconnect: true },
  reauth_required: { label: "Neu verbinden nötig", tone: "bad", canSync: false, needsReconnect: true },
  account_not_linked: { label: "Kein Google-Health-Profil", tone: "bad", canSync: true, needsReconnect: false },
  api_disabled: { label: "API nicht aktiviert", tone: "bad", canSync: true, needsReconnect: false },
  error: { label: "Fehler", tone: "bad", canSync: true, needsReconnect: false },
};

export const TONE_CLASS = { good: "text-good", warn: "text-warn", bad: "text-bad", idle: "text-faint" } as const;
