import { createFlow } from "@/lib/google/oauth";
import { unavailable } from "@/lib/server/http";
import { saveFlow } from "@/lib/server/session";

export async function GET() {
  const blocked = unavailable();
  if (blocked) return blocked;
  const { flow, url } = createFlow("login");
  await saveFlow(flow);
  return Response.redirect(url, 302);
}
