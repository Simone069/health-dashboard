import { STRENGTH_FOCUSES } from "@/lib/coach/types";
import { authorize, json } from "@/lib/server/http";
import { DatabaseError, db, isMissingTable } from "@/lib/server/supabase";

/** Ordnet einer eigenen Krafteinheit einen Schwerpunkt zu; `focus: null` entfernt ihn. */
export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { activityId?: unknown; focus?: unknown } | null;
  const id = body?.activityId;
  const focus = body?.focus;
  if (typeof id !== "string" || !(focus === null || (STRENGTH_FOCUSES as readonly unknown[]).includes(focus)))
    return json({ error: "Ungültige Angabe." }, 400);

  const user_id = auth.user.id;
  const { error } = focus
    ? await db().from("activity_labels").upsert({ user_id, activity_id: id, focus }, { onConflict: "user_id,activity_id" })
    : await db().from("activity_labels").delete().eq("user_id", user_id).eq("activity_id", id);
  if (!error) return json({ ok: true });
  // Fremdschlüssel: Diese Aktivität gehört nicht zu dir oder existiert nicht mehr.
  if (error.code === "23503") return json({ error: "Aktivität nicht gefunden." }, 404);
  const failure = new DatabaseError("Zuordnung speichern", error);
  if (isMissingTable(failure)) return json({ error: "In Supabase fehlt das neueste Datenbank-Update." }, 503);
  throw failure;
}
