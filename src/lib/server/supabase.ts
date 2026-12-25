import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./config";

let client: SupabaseClient | undefined;

/** Server-Client mit Secret Key. Umgeht RLS, darf deshalb nie in Client Components importiert werden. */
export function db(): SupabaseClient {
  client ??= createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Gesundheitsdaten nie aus einem Cache beantworten.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  return client;
}

export class DatabaseError extends Error {
  readonly code: string | undefined;
  constructor(action: string, cause: { message: string; code?: string }) {
    super(`Supabase: ${action} fehlgeschlagen (${cause.code ?? "?"}: ${cause.message})`);
    this.name = "DatabaseError";
    this.code = cause.code;
  }
}

/** Die Tabelle fehlt: Eine neuere Migration wurde in Supabase noch nicht ausgeführt. */
export const isMissingTable = (e: unknown) => e instanceof DatabaseError && (e.code === "PGRST205" || e.code === "42P01");

const PAGE = 1000;

/** Supabase liefert höchstens 1000 Zeilen pro Anfrage; dies holt alle Seiten. */
export async function fetchAll<T>(
  action: string,
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new DatabaseError(action, error);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function upsertAll(table: string, rows: object[], onConflict: string): Promise<void> {
  for (let i = 0; i < rows.length; i += PAGE) {
    const { error } = await db().from(table).upsert(rows.slice(i, i + PAGE), { onConflict });
    if (error) throw new DatabaseError(`${table} speichern`, error);
  }
}
