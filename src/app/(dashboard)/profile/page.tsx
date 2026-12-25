import type { Metadata } from "next";
import { FormResult, SchemaHint } from "@/components/coach";
import { Card, PageHeader } from "@/components/ui";
import { formatDay, formatValue } from "@/lib/format";
import { getCoach } from "@/lib/server/coach";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const params = await searchParams;
  const { user, today } = await getContext();
  const c = await getCoach();
  const p = c.own;
  return (
    <>
      <PageHeader title="Profil" subtitle="Grundlage für Kalorien und Training" />
      <FormResult params={params} />
      {!c.available ? (
        <SchemaHint />
      ) : (
        <Card className="max-w-3xl">
          <form action="/api/profile" method="post">
            <input type="hidden" name="section" value="body" />
            <fieldset disabled={!user} className="grid gap-5 sm:grid-cols-2">
              <legend className="sr-only">Körperdaten und Ziel</legend>
              <Field label="Geburtsdatum"><input type="date" name="birthDate" className="field w-full" min="1900-01-02" max={today} defaultValue={p.birthDate ?? ""} autoComplete="bday" /></Field>
              <Field label="Geschlecht für die Formel" hint="Ohne Angabe nimmt die App die Mitte beider Formeln.">
                <select name="sex" className="field w-full" defaultValue={p.sex ?? ""}>
                  <option value="">Keine Angabe</option>
                  <option value="female">Weiblich</option>
                  <option value="male">Männlich</option>
                </select>
              </Field>
              <Field label="Körpergrösse (cm)" hint={c.profile.heightCm && !p.heightCm ? `Aus Google Health: ${formatValue(c.profile.heightCm, "int")} cm` : undefined}>
                <input name="heightCm" inputMode="decimal" className="field w-full" defaultValue={p.heightCm ?? ""} placeholder="z. B. 178" />
              </Field>
              <Field label="Gewicht (kg)" hint={c.latestWeight ? `Verwendet wird die letzte Messung aus Google Health: ${formatValue(c.latestWeight.weightKg, "decimal1")} kg, ${formatDay(c.latestWeight.date)}` : "Eine Messung aus Google Health hat Vorrang."}>
                <input name="weightKg" inputMode="decimal" className="field w-full" defaultValue={p.weightKg ?? ""} placeholder="z. B. 75" />
              </Field>
              <Field label="Aktivität im Alltag" hint="Nur nötig, bis Google 10 Tage Verbrauch geliefert hat, und zum Vergleich.">
                <select name="activityLevel" className="field w-full" defaultValue={p.activityLevel ?? ""}>
                  <option value="">Keine Angabe</option>
                  <option value="low">Meist sitzend, wenig Sport</option>
                  <option value="medium">Regelmässig in Bewegung</option>
                  <option value="high">Körperliche Arbeit oder viel Sport</option>
                </select>
              </Field>
              <Field label="Ziel">
                <select name="goal" className="field w-full" defaultValue={p.goal}>
                  <option value="lose">Abnehmen</option>
                  <option value="maintain">Gewicht halten</option>
                  <option value="gain">Aufbauen</option>
                </select>
              </Field>
              <div className="sm:col-span-2">
                <button type="submit" className="btn-primary">Profil speichern</button>
                <p className="mt-3 text-sm text-muted">
                  {user ? "Die Angaben liegen nur in deiner Supabase-Datenbank. Sie werden mitgelöscht, wenn du unter Verbindung alle Gesundheitsdaten löschst." : "Im Demo-Modus kannst du nichts speichern. Die Angaben sind erfunden."}
                </p>
              </div>
            </fieldset>
          </form>
        </Card>
      )}
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
