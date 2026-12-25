import { authorize, redirectTo } from "@/lib/server/http";
import { destroySession } from "@/lib/server/session";

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  await destroySession();
  return redirectTo("/login", 303);
}
