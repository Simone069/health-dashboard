import { syncUser } from "@/lib/google/sync";
import { safeEqual } from "@/lib/server/crypto";
import { json, unavailable } from "@/lib/server/http";
import { DatabaseError, db } from "@/lib/server/supabase";

export const maxDuration = 300;

/** Wird von Vercel Cron aufgerufen, das CRON_SECRET als Bearer-Token mitschickt. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`))
    return json({ error: "Nicht erlaubt." }, 401);
  const blocked = unavailable();
  if (blocked) return blocked;

  // Verbindungen, die eine Handlung brauchen, werden erst nach erneutem Verbinden wieder abgefragt.
  const { data, error } = await db().from("google_connections").select("user_id").not("state", "in", "(reauth_required)");
  if (error) throw new DatabaseError("Verbindungen lesen", error);
  const results: string[] = [];
  for (const { user_id } of data) {
    try {
      results.push((await syncUser(user_id, "cron")).status);
    } catch (e) {
      console.error("[cron]", e);
      results.push("failed");
    }
  }
  return json({ results }, results.includes("failed") ? 500 : 200);
}
