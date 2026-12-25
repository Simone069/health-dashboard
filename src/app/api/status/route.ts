import { authorize, json } from "@/lib/server/http";
import { supabaseRepository } from "@/lib/server/repository";

/** Verbindungsstatus ohne Tokens. */
export async function GET(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  try {
    return json(await supabaseRepository(auth.user.id).connection());
  } catch (e) {
    console.error("[status]", e);
    return json({ error: "Status konnte nicht gelesen werden." }, 500);
  }
}
