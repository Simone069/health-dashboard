import { describeError, saveConnection } from "@/lib/google/connection";
import { healthClient } from "@/lib/google/health-client";
import { exchangeCode, HEALTH_SCOPES, OAuthError, readIdToken, revokeToken } from "@/lib/google/oauth";
import type { ConnectionState } from "@/lib/data/types";
import { isAllowedEmail } from "@/lib/server/config";
import { currentUser } from "@/lib/server/context";
import { safeEqual } from "@/lib/server/crypto";
import { redirectTo, unavailable } from "@/lib/server/http";
import { createSession, takeFlow } from "@/lib/server/session";
import { DatabaseError, db } from "@/lib/server/supabase";

export async function GET(request: Request) {
  const blocked = unavailable();
  if (blocked) return blocked;
  const params = new URL(request.url).searchParams;
  const flow = await takeFlow();
  const back = (code: string) => redirectTo(`${flow?.purpose === "connect" ? "/connection" : "/login"}?error=${code}`);

  const state = params.get("state");
  if (!flow || !state || !safeEqual(state, flow.state)) return back("state");
  if (params.get("error")) return back(params.get("error") === "access_denied" ? "denied" : "google");
  const code = params.get("code");
  if (!code) return back("google");

  try {
    const tokens = await exchangeCode(code, flow.verifier);
    const identity = readIdToken(tokens.id_token, flow.nonce);

    if (flow.purpose === "login") {
      if (!isAllowedEmail(identity.email)) return back("not_allowed");
      const { data, error } = await db()
        .from("app_users")
        .upsert({ google_sub: identity.sub, email: identity.email, last_login_at: new Date().toISOString() }, { onConflict: "google_sub" })
        .select("id")
        .single();
      if (error) throw new DatabaseError("Konto speichern", error);
      await createSession(data.id);
      return redirectTo("/");
    }

    const user = await currentUser();
    if (!user || user.id !== flow.userId) return back("session");
    const { data: stored, error } = await db().from("app_users").select("google_sub").eq("id", user.id).single();
    if (error) throw new DatabaseError("Konto lesen", error);
    if (stored.google_sub !== identity.sub) {
      await revokeToken(tokens.access_token);
      return back("other_account");
    }
    const refreshToken = tokens.refresh_token;
    if (!refreshToken) return back("no_refresh_token");

    // Erst prüfen, ob die API wirklich antwortet, bevor "verbunden" angezeigt wird.
    let health: { state: ConnectionState; healthUserId: string | null; error: string | null };
    try {
      const { healthUserId } = await healthClient(async () => tokens.access_token).identity();
      const granted = (tokens.scope ?? "").split(" ");
      const complete = Object.values(HEALTH_SCOPES).every((s) => granted.includes(s));
      health = {
        state: complete ? "connected" : "missing_scope",
        healthUserId: healthUserId ?? null,
        error: complete ? null : "Du hast nicht alle Berechtigungen erteilt. Einige Werte bleiben leer.",
      };
    } catch (e) {
      const d = describeError(e);
      health = { state: d.state, healthUserId: null, error: d.message };
    }
    await saveConnection(user.id, { ...tokens, refresh_token: refreshToken }, health);
    return redirectTo("/connection"); // Dort startet die erste Synchronisation automatisch.
  } catch (e) {
    console.error("[oauth] Callback fehlgeschlagen:", e instanceof Error ? e.message : e);
    return back(e instanceof OAuthError ? "google" : "internal");
  }
}
