import "server-only";
import { appUrl, configProblems, isDemo } from "./config";
import { currentUser, type User } from "./context";

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const redirectTo = (path: string, status: 302 | 303 = 302) =>
  new Response(null, { status, headers: { Location: `${appUrl()}${path}`, "Cache-Control": "no-store" } });

/** Antwort, falls die App im Demo-Modus läuft oder nicht eingerichtet ist. */
export function unavailable(): Response | null {
  if (isDemo()) return json({ error: "Im Demo-Modus nicht verfügbar." }, 409);
  if (configProblems().length) return json({ error: "Die App ist noch nicht vollständig eingerichtet." }, 503);
  return null;
}

/** Prüft Einrichtung, Herkunft (gegen CSRF bei POST) und Anmeldung. */
export async function authorize(request: Request): Promise<{ user: User } | { response: Response }> {
  const blocked = unavailable();
  if (blocked) return { response: blocked };
  if (request.method !== "GET" && request.headers.get("origin") !== appUrl())
    return { response: json({ error: "Ungültige Herkunft der Anfrage. Stimmt APP_URL?" }, 403) };
  const user = await currentUser();
  return user ? { user } : { response: json({ error: "Nicht angemeldet." }, 401) };
}
