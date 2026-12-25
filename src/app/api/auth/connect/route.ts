import { createFlow } from "@/lib/google/oauth";
import { currentUser } from "@/lib/server/context";
import { redirectTo, unavailable } from "@/lib/server/http";
import { saveFlow } from "@/lib/server/session";

/** Fordert zusätzlich zur Anmeldung den Lesezugriff auf Google Health an. */
export async function GET() {
  const blocked = unavailable();
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return redirectTo("/login");
  const { flow, url } = createFlow("connect", user.id);
  await saveFlow(flow);
  return Response.redirect(url, 302);
}
