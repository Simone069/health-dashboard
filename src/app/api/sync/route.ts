import { syncUser } from "@/lib/google/sync";
import { authorize, json } from "@/lib/server/http";

export const maxDuration = 300;

/** Startet die Synchronisation für die angemeldete Person und wartet auf das Ergebnis. */
export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const trigger = new URL(request.url).searchParams.get("trigger");
  try {
    const result = await syncUser(auth.user.id, trigger === "visit" ? "visit" : "manual");
    return json(result, result.status === "already_running" || result.status === "not_connected" ? 409 : 200);
  } catch (e) {
    console.error("[sync] fehlgeschlagen", e);
    return json({ error: "Synchronisation fehlgeschlagen. Details stehen im Server-Log." }, 500);
  }
}
