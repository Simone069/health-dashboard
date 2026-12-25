import { parsePlan } from "@/lib/coach/types";
import { isDate, localDate } from "@/lib/dates";
import { appTimeZone } from "@/lib/server/config";
import { authorize, redirectTo } from "@/lib/server/http";
import { DatabaseError, db, isMissingTable } from "@/lib/server/supabase";

/** Leeres Feld → null, ungültiger Wert → undefined */
function number(value: FormDataEntryValue | null, min: number, max: number): number | null | undefined {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}
function choice(value: FormDataEntryValue | null, allowed: string[]): string | null | undefined {
  const text = String(value ?? "");
  return text === "" ? null : allowed.includes(text) ? text : undefined;
}

/** Speichert entweder die Körperdaten (`section=body`) oder den Wochenplan (`section=plan`). */
export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const form = await request.formData();
  const isPlan = form.get("section") === "plan";
  const back = isPlan ? "/training" : "/profile";

  let values: Record<string, unknown>;
  if (isPlan) {
    const days = form.getAll("day");
    values = { week_plan: form.get("clear") ? null : (parsePlan(days) ?? undefined) };
  } else {
    const birth = String(form.get("birthDate") ?? "");
    values = {
      birth_date: birth === "" ? null : isDate(birth) && birth > "1900-01-01" && birth < localDate(new Date(), appTimeZone()) ? birth : undefined,
      sex: choice(form.get("sex"), ["female", "male"]),
      height_cm: number(form.get("heightCm"), 100, 250),
      weight_kg: number(form.get("weightKg"), 30, 300),
      activity_level: choice(form.get("activityLevel"), ["low", "medium", "high"]),
      goal: choice(form.get("goal"), ["lose", "maintain", "gain"]) ?? "maintain",
    };
  }
  if (Object.values(values).some((v) => v === undefined)) return redirectTo(`${back}?error=invalid`, 303);

  const { error } = await db()
    .from("user_profiles")
    .upsert({ ...values, user_id: auth.user.id, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    const failure = new DatabaseError("Profil speichern", error);
    if (isMissingTable(failure)) return redirectTo(`${back}?error=schema`, 303);
    throw failure;
  }
  return redirectTo(`${back}?notice=saved`, 303);
}
