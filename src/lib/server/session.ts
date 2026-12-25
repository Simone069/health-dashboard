import "server-only";
import { cookies } from "next/headers";
import { appUrl } from "./config";
import { open, seal } from "./crypto";

const SESSION_DAYS = 30;
const secure = () => appUrl().startsWith("https://");
/** `__Host-` bindet das Cookie an genau diese Adresse, setzt aber HTTPS voraus. */
const cookieName = (name: string) => (secure() ? `__Host-${name}` : name);

async function setSealed(name: string, value: object, maxAge: number) {
  const payload = JSON.stringify({ ...value, exp: Date.now() + maxAge * 1000 });
  (await cookies()).set(cookieName(name), seal(payload, "SESSION_SECRET", name), {
    httpOnly: true,
    secure: secure(),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

async function readSealed<T>(name: string): Promise<T | null> {
  const raw = (await cookies()).get(cookieName(name))?.value;
  if (!raw) return null;
  try {
    const data = JSON.parse(open(raw, "SESSION_SECRET", name));
    return typeof data.exp === "number" && data.exp > Date.now() ? (data as T) : null;
  } catch {
    return null;
  }
}

export const createSession = (userId: string) => setSealed("hd_session", { userId }, SESSION_DAYS * 86_400);
export const readSession = () => readSealed<{ userId: string }>("hd_session");
export const destroySession = async () => void (await cookies()).delete({ name: cookieName("hd_session"), path: "/", secure: secure() });

export type OAuthFlow = {
  purpose: "login" | "connect";
  state: string;
  nonce: string;
  verifier: string;
  userId?: string;
};

export const saveFlow = (flow: OAuthFlow) => setSealed("hd_oauth", flow, 600);

/** Liest den laufenden OAuth-Vorgang genau einmal. */
export async function takeFlow(): Promise<OAuthFlow | null> {
  const flow = await readSealed<OAuthFlow>("hd_oauth");
  (await cookies()).delete({ name: cookieName("hd_oauth"), path: "/", secure: secure() });
  return flow;
}
