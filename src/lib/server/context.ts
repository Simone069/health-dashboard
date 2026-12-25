import "server-only";
import { cache } from "react";
import { demoRepository } from "@/lib/data/demo";
import type { HealthRepository } from "@/lib/data/types";
import { addDays, localDate } from "@/lib/dates";

export type AppContext = {
  mode: "demo";
  repo: HealthRepository;
  timeZone: string;
  today: string;
  yesterday: string;
};

/** Phase 1: nur Beispieldaten. Supabase und Google folgen in Phase 2 und 3. */
export const getContext = cache(async (): Promise<AppContext> => {
  const timeZone = process.env.APP_TIMEZONE || "Europe/Zurich";
  const today = localDate(new Date(), timeZone);
  return { mode: "demo", repo: demoRepository(timeZone), timeZone, today, yesterday: addDays(today, -1) };
});
