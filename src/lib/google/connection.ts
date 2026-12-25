import "server-only";
import type { ConnectionState } from "@/lib/data/types";
import { open, seal } from "@/lib/server/crypto";
import { DatabaseError, db, isMissingTable } from "@/lib/server/supabase";
import { HealthApiError } from "./health-client";
import { OAuthError, refreshAccessToken, type TokenResponse } from "./oauth";

const context = (userId: string, kind: "refresh" | "access") => `${kind}:${userId}`;

export type StoredConnection = {
  user_id: string;
  refresh_token_enc: string;
  access_token_enc: string | null;
  access_token_expires_at: string | null;
  scopes: string[];
  state: ConnectionState;
  cursors: Record<string, string>;
};

const accessColumns = (userId: string, t: TokenResponse) => ({
  access_token_enc: seal(t.access_token, "TOKEN_ENCRYPTION_KEY", context(userId, "access")),
  access_token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
});

export async function saveConnection(
  userId: string,
  tokens: TokenResponse & { refresh_token: string },
  health: { state: ConnectionState; healthUserId: string | null; error: string | null },
) {
  const { error } = await db().from("google_connections").upsert({
    user_id: userId,
    refresh_token_enc: seal(tokens.refresh_token, "TOKEN_ENCRYPTION_KEY", context(userId, "refresh")),
    refresh_token_expires_at: tokens.refresh_token_expires_in
      ? new Date(Date.now() + tokens.refresh_token_expires_in * 1000).toISOString()
      : null,
    ...accessColumns(userId, tokens),
    scopes: (tokens.scope ?? "").split(" ").filter(Boolean),
    state: health.state,
    health_user_id: health.healthUserId,
    last_error: health.error,
    connected_at: new Date().toISOString(),
  });
  if (error) throw new DatabaseError("Verbindung speichern", error);
}

export async function loadConnection(userId: string): Promise<StoredConnection | null> {
  const { data, error } = await db()
    .from("google_connections")
    .select("user_id, refresh_token_enc, access_token_enc, access_token_expires_at, scopes, state, cursors")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new DatabaseError("Verbindung lesen", error);
  return data;
}

export async function updateConnection(userId: string, values: object) {
  const { error } = await db().from("google_connections").update(values).eq("user_id", userId);
  if (error) throw new DatabaseError("Verbindung aktualisieren", error);
}

export const decryptRefreshToken = (c: StoredConnection) =>
  open(c.refresh_token_enc, "TOKEN_ENCRYPTION_KEY", context(c.user_id, "refresh"));

/** Liefert ein gültiges Access Token und erneuert es bei Bedarf über den Refresh Token. */
export function tokenProvider(c: StoredConnection) {
  let token: string | null = null;
  let expiresAt = 0;
  if (c.access_token_enc && c.access_token_expires_at) {
    try {
      token = open(c.access_token_enc, "TOKEN_ENCRYPTION_KEY", context(c.user_id, "access"));
      expiresAt = Date.parse(c.access_token_expires_at);
    } catch {
      // Wird unten einfach neu geholt.
    }
  }
  return async (forceRefresh = false): Promise<string> => {
    if (token && !forceRefresh && expiresAt - Date.now() > 60_000) return token;
    const fresh = await refreshAccessToken(decryptRefreshToken(c));
    token = fresh.access_token;
    expiresAt = Date.now() + fresh.expires_in * 1000;
    await updateConnection(c.user_id, {
      ...accessColumns(c.user_id, fresh),
      ...(fresh.refresh_token && {
        refresh_token_enc: seal(fresh.refresh_token, "TOKEN_ENCRYPTION_KEY", context(c.user_id, "refresh")),
      }),
    });
    return token;
  };
}

/** Übersetzt einen Fehler in Status, Code und eine verständliche Meldung (ohne geheime Daten). */
export function describeError(e: unknown): { state: ConnectionState; code: string; message: string; fatal: boolean } {
  if (e instanceof OAuthError) {
    if (e.code === "invalid_grant")
      return {
        state: "reauth_required",
        code: e.code,
        message: "Der Zugriff ist abgelaufen oder wurde widerrufen. Verbinde Google Health erneut.",
        fatal: true,
      };
    return { state: "error", code: e.code, message: `Google hat die Anmeldung abgelehnt: ${e.code}. Prüfe Client-ID und Client-Secret.`, fatal: true };
  }
  if (e instanceof HealthApiError) {
    const code = e.reason ?? e.status;
    if (code === "ACCOUNT_NOT_LINKED")
      return {
        state: "account_not_linked",
        code,
        message: "Dein Google-Konto hat kein Google-Health-Profil. Öffne die Google-Health-App, melde dich mit diesem Konto an und erstelle ein Profil oder ziehe dein Fitbit-Konto um. Synchronisiere danach hier erneut.",
        fatal: true,
      };
    if (code === "SERVICE_DISABLED")
      return {
        state: "api_disabled",
        code,
        message: "Die Google Health API ist im Google-Cloud-Projekt nicht aktiviert. Aktiviere sie und warte einige Minuten.",
        fatal: true,
      };
    if (e.httpStatus === 401)
      return { state: "reauth_required", code, message: "Google akzeptiert die Anmeldung nicht mehr. Verbinde Google Health erneut.", fatal: true };
    if (code === "MISSING_OAUTH_SCOPE" || code === "ACCESS_TOKEN_SCOPE_INSUFFICIENT")
      return { state: "missing_scope", code, message: "Du hast diese Berechtigung bei Google nicht erteilt.", fatal: false };
    if (e.httpStatus === 403)
      return { state: "error", code, message: `Google verweigert den Zugriff auf diese Daten (${code}).`, fatal: false };
    if (e.httpStatus === 429)
      return { state: "error", code, message: "Das Anfragelimit von Google ist erreicht. Die nächste Synchronisation holt den Rest nach.", fatal: true };
    return { state: "error", code, message: `Google Health API: ${e.message}`.slice(0, 300), fatal: false };
  }
  if (isMissingTable(e))
    return {
      state: "error",
      code: "DATABASE_UPDATE",
      message: "In Supabase fehlt eine Tabelle. Führe die neueste Datei aus supabase/migrations im SQL Editor aus.",
      fatal: false,
    };
  if (e instanceof DatabaseError)
    return { state: "error", code: "DATABASE", message: "Supabase konnte die Daten nicht speichern. Details stehen im Server-Log.", fatal: true };
  return { state: "error", code: "INTERNAL", message: "Unerwarteter Fehler. Details stehen im Server-Log.", fatal: false };
}
