import { decryptRefreshToken, loadConnection } from "@/lib/google/connection";
import { revokeToken } from "@/lib/google/oauth";
import { authorize, redirectTo } from "@/lib/server/http";
import { DatabaseError, db, isMissingTable } from "@/lib/server/supabase";

const DATA_TABLES = ["daily_metrics", "activities", "sleep_sessions", "heart_rate_buckets", "latest_heart_rate", "sync_runs", "body_measurements", "user_profiles"];

/** Widerruft den Zugriff bei Google und löscht die Tokens, auf Wunsch auch alle Gesundheitsdaten. */
export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const userId = auth.user.id;
  const deleteData = (await request.formData()).get("deleteData") === "on";

  const connection = await loadConnection(userId);
  let revoked = true;
  if (connection) {
    try {
      revoked = await revokeToken(decryptRefreshToken(connection));
    } catch {
      revoked = false; // z. B. nach einem Wechsel von TOKEN_ENCRYPTION_KEY
    }
  }
  for (const table of ["google_connections", ...(deleteData ? DATA_TABLES : [])]) {
    const { error } = await db().from(table).delete().eq("user_id", userId);
    const failure = error && new DatabaseError(`${table} löschen`, error);
    if (failure && !isMissingTable(failure)) throw failure;
  }
  return redirectTo(`/connection?notice=${revoked ? "disconnected" : "disconnected_not_revoked"}`, 303);
}
