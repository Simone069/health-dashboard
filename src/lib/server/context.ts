import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { demoRepository } from "@/lib/data/demo";
import type { HealthRepository } from "@/lib/data/types";
import { addDays, localDate } from "@/lib/dates";
import { appTimeZone, configProblems, isAllowedEmail, isDemo } from "./config";
import { supabaseRepository } from "./repository";
import { readSession } from "./session";
import { DatabaseError, db } from "./supabase";

export type User = { id: string; email: string };

export type AppContext = {
  user: User | null;
  repo: HealthRepository;
  timeZone: string;
  today: string;
  yesterday: string;
};

/** Angemeldete Person oder `null`. Die Freigabeliste wird bei jeder Anfrage neu geprüft. */
export const currentUser = cache(async (): Promise<User | null> => {
  const session = await readSession();
  if (!session) return null;
  const { data, error } = await db().from("app_users").select("id, email").eq("id", session.userId).maybeSingle();
  if (error) throw new DatabaseError("Konto lesen", error);
  return data && isAllowedEmail(data.email) ? data : null;
});

/** Datenzugriff für alle Dashboard-Seiten. `user` ist nur im Demo-Modus `null`. */
export const getContext = cache(async (): Promise<AppContext> => {
  const timeZone = appTimeZone();
  const today = localDate(new Date(), timeZone);
  const base = { timeZone, today, yesterday: addDays(today, -1) };
  if (isDemo()) return { ...base, user: null, repo: demoRepository(timeZone) };
  if (configProblems().length) redirect("/setup");
  const user = await currentUser();
  if (!user) redirect("/login");
  return { ...base, user, repo: supabaseRepository(user.id) };
});
