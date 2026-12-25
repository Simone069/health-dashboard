import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./config";

type KeyName = "TOKEN_ENCRYPTION_KEY" | "SESSION_SECRET";

const keyOf = (name: KeyName) => Buffer.from(env(name), "base64");

/**
 * AES-256-GCM. `context` wird mit authentifiziert: Ein verschlüsselter Wert lässt sich
 * nicht für einen anderen Zweck oder eine andere Person wiederverwenden.
 */
export function seal(plain: string, keyName: KeyName, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(keyName), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url")}`;
}

/** Wirft bei falschem Schlüssel, Kontext oder veränderten Daten. */
export function open(sealed: string, keyName: KeyName, context: string): string {
  if (!sealed.startsWith("v1.")) throw new Error("Unbekanntes Format");
  const raw = Buffer.from(sealed.slice(3), "base64url");
  if (raw.length < 28) throw new Error("Ungültige Daten");
  const decipher = createDecipheriv("aes-256-gcm", keyOf(keyName), raw.subarray(0, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(a), hash(b));
}

export const randomToken = () => randomBytes(32).toString("base64url");
export const sha256url = (v: string) => createHash("sha256").update(v).digest("base64url");
