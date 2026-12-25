import "server-only";
import { appUrl, env } from "@/lib/server/config";
import { randomToken, sha256url } from "@/lib/server/crypto";
import type { OAuthFlow } from "@/lib/server/session";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

const LOGIN_SCOPES = ["openid", "email"];

/** Nur Lesezugriff und nur, was das Dashboard anzeigt. */
export const HEALTH_SCOPES = {
  activity: "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
  metrics: "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
  sleep: "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
} as const;

export const redirectUri = () => `${appUrl()}/api/auth/callback`;

export function createFlow(purpose: OAuthFlow["purpose"], userId?: string): { flow: OAuthFlow; url: string } {
  const flow: OAuthFlow = { purpose, userId, state: randomToken(), nonce: randomToken(), verifier: randomToken() };
  const params = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: [...LOGIN_SCOPES, ...(purpose === "connect" ? Object.values(HEALTH_SCOPES) : [])].join(" "),
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: sha256url(flow.verifier),
    code_challenge_method: "S256",
  });
  if (purpose === "connect") {
    // Beides ist nötig, damit Google (erneut) einen Refresh Token ausstellt.
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  } else {
    params.set("prompt", "select_account");
  }
  return { flow, url: `${AUTH_URL}?${params}` };
}

export type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  /** Sekunden; nur bei befristetem Zugriff, z. B. im Testing-Modus */
  refresh_token_expires_in?: number;
  scope?: string;
  id_token?: string;
};

export class OAuthError extends Error {
  constructor(
    readonly code: string,
    readonly description: string,
  ) {
    super(`Google OAuth: ${code} (${description})`);
    this.name = "OAuthError";
  }
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), ...params }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new OAuthError(body.error ?? `http_${res.status}`, body.error_description ?? "ohne Beschreibung");
  return body;
}

export const exchangeCode = (code: string, verifier: string) =>
  tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirectUri() });

export const refreshAccessToken = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

/** `true`, wenn Google den Widerruf bestätigt hat oder das Token bereits ungültig war. */
export async function revokeToken(token: string): Promise<boolean> {
  try {
    const res = await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok || res.status === 400;
  } catch {
    return false;
  }
}

/**
 * Prüft die Angaben im ID-Token. Die Signatur muss nicht geprüft werden, weil das Token
 * direkt per TLS vom Token-Endpunkt kommt (OpenID Connect Core 3.1.3.7).
 */
export function readIdToken(idToken: string | undefined, nonce: string): { sub: string; email: string } {
  const fail = (why: string) => new OAuthError("invalid_id_token", why);
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString("utf8"));
  } catch {
    throw fail("nicht lesbar");
  }
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") throw fail("falscher Aussteller");
  if (claims.aud !== env("GOOGLE_CLIENT_ID")) throw fail("falscher Empfänger");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) throw fail("abgelaufen");
  if (claims.nonce !== nonce) throw fail("falsche Nonce");
  if (typeof claims.sub !== "string" || typeof claims.email !== "string" || claims.email_verified !== true)
    throw fail("keine bestätigte E-Mail-Adresse");
  return { sub: claims.sub, email: claims.email };
}
