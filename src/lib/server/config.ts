import "server-only";

const REQUIRED = [
  "APP_URL",
  "ALLOWED_GOOGLE_EMAILS",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "TOKEN_ENCRYPTION_KEY",
  "SESSION_SECRET",
] as const;

export const isDemo = () => process.env.DEMO_MODE === "true";

export const appTimeZone = () => process.env.APP_TIMEZONE || "Europe/Zurich";

/** Probleme in der Konfiguration, ohne je einen Wert preiszugeben. */
export function configProblems(): string[] {
  const problems: string[] = REQUIRED.filter((k) => !process.env[k]?.trim()).map((k) => `${k} fehlt`);
  for (const k of ["TOKEN_ENCRYPTION_KEY", "SESSION_SECRET"] as const) {
    const v = process.env[k]?.trim();
    if (v && Buffer.from(v, "base64").length !== 32) problems.push(`${k} muss 32 Bytes in Base64 sein`);
  }
  if (process.env.APP_URL && !URL.canParse(process.env.APP_URL)) problems.push("APP_URL ist keine gültige Adresse");
  return problems;
}

export function env(name: (typeof REQUIRED)[number]): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return value;
}

export const appUrl = () => new URL(env("APP_URL")).origin;

export function isAllowedEmail(email: string): boolean {
  return env("ALLOWED_GOOGLE_EMAILS")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}
