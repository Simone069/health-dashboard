import type { Metadata } from "next";
import Link from "next/link";
import { ChartCard } from "@/components/charts/chart-card";
import { TrendChart } from "@/components/charts/trend-chart";
import { SchemaHint, Sources } from "@/components/coach";
import { Card, EmptyState, MiniStat, PageHeader } from "@/components/ui";
import type { Missing, Range } from "@/lib/coach/nutrition";
import { COLORS } from "@/lib/colors";
import { addDays, eachDay } from "@/lib/dates";
import { formatDay, formatValue } from "@/lib/format";
import { getCoach } from "@/lib/server/coach";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Ernährung" };

const GOALS = { lose: "Abnehmen", maintain: "Gewicht halten", gain: "Aufbauen" };
const MISSING: Record<Missing, string> = {
  birthDate: "Geburtsdatum",
  heightCm: "Körpergrösse",
  weightKg: "Gewicht",
  burn: "Aktivität im Alltag, solange Google noch keine 10 Tage Verbrauch geliefert hat",
};
const grams = (r: Range) => `${formatValue(r.min, "int")}–${formatValue(r.max, "int")} g`;

export default async function NutritionPage() {
  const { today } = await getContext();
  const c = await getCoach();
  const n = c.nutrition;
  const byDate = new Map(c.weights.map((w) => [w.date, w.weightKg]));
  const weightRows = eachDay(addDays(today, -89), today).map((date) => ({ date, value: byDate.get(date) ?? null }));

  return (
    <>
      <PageHeader title="Ernährung" subtitle="Kalorien und Nährstoffe aus deinem gemessenen Verbrauch" />
      {!c.available ? (
        <SchemaHint />
      ) : n.status === "minor" ? (
        <Card>
          <EmptyState title="Keine Kalorienempfehlung unter 18 Jahren" hint="Im Wachstum passen diese Formeln nicht. Sprich mit einer Ärztin, einem Arzt oder einer Ernährungsberatung." />
        </Card>
      ) : n.status === "missing" ? (
        <Card>
          <h2 className="font-semibold">Diese Angaben fehlen noch</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{n.missing.map((m) => <li key={m}>{MISSING[m]}</li>)}</ul>
          <Link href="/profile" className="btn-primary mt-5">Profil ausfüllen</Link>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <h2 className="text-sm text-muted">Tagesziel, {GOALS[n.applied]}</h2>
              <p className="mt-2 text-4xl font-bold tracking-tight">
                {formatValue(n.target, "int")}
                <span className="ml-2 text-xl font-normal text-muted">kcal</span>
              </p>
              <dl className="mt-5 divide-y divide-line border-t border-line text-sm">
                <Row label={n.source === "measured" ? `Gemessener Verbrauch, Ø aus ${c.burn!.days} Tagen` : "Geschätzter Verbrauch nach Formel"} value={`${formatValue(n.burn, "int")} kcal`} />
                <Row
                  label={n.applied === "lose" ? "Defizit" : n.applied === "gain" ? "Überschuss" : "Anpassung"}
                  value={n.applied === "maintain" ? "keine" : `${n.target < n.burn ? "−" : "+"}${formatValue(Math.abs(n.target - n.burn), "int")} kcal`}
                />
                <Row label="Ruheumsatz nach Formel" value={`${formatValue(n.resting, "int")} kcal`} />
              </dl>
              {n.notes.length > 0 && <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm">{n.notes.map((t) => <li key={t}>{t}</li>)}</ul>}
              <Link href="/profile" className="btn mt-5">Ziel oder Angaben ändern</Link>
            </Card>

            <Card>
              <h2 className="text-sm text-muted">Nährstoffe pro Tag</h2>
              <dl className="mt-3 divide-y divide-line">
                <Macro label="Protein" value={grams(n.protein)} detail={n.trains ? "1.4 bis 2 g pro kg Körpergewicht" : "0.8 bis 1.4 g pro kg, da weniger als 2 Trainings pro Woche"} />
                <Macro label="Fett" value={grams(n.fat)} detail="20 bis 35 % der Kalorien" />
                <Macro label="Kohlenhydrate" value={grams(n.carbs)} detail="Der Rest, an harten Trainingstagen eher das obere Ende" />
              </dl>
            </Card>
          </div>

          {c.burn && (
            <Card className="mt-4">
              <h2 className="font-semibold">Trainingstage und freie Tage</h2>
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:max-w-lg">
                <MiniStat label="Ø Verbrauch mit Training (kcal)" value={c.burn.training} format="int" />
                <MiniStat label="Ø Verbrauch ohne Training (kcal)" value={c.burn.rest} format="int" />
              </dl>
              <p className="mt-4 max-w-prose text-sm text-muted">Das Tagesziel gilt für jeden Tag. Entscheidend ist der Schnitt über die Woche, du kannst also an Trainingstagen mehr und an freien Tagen weniger essen.</p>
            </Card>
          )}
        </>
      )}

      {c.available && n.status !== "minor" && (
        <>
          <ChartCard
            className="mt-4"
            title="Gewicht"
            subtitle={c.trend === null ? "Letzte 90 Tage, kg" : `Letzte 90 Tage, kg. Aktuell ${formatWeight(c.trend)} pro Woche`}
            table={c.weights.length ? { columns: ["Tag", "Gewicht (kg)"], rows: c.weights.map((w) => [formatDay(w.date, "weekday"), formatValue(w.weightKg, "decimal1")]).reverse() } : undefined}
          >
            {c.weights.length > 1 ? (
              <TrendChart data={weightRows} kind="line" format="decimal1" series={[{ key: "value", label: "Gewicht (kg)", color: COLORS.steps }]} connect height={220} />
            ) : (
              <EmptyState title="Noch kein Gewichtsverlauf" hint="Trage dein Gewicht in der Google-Health-App ein oder verbinde dort eine Waage. Nach der Synchronisation erscheint es hier." />
            )}
          </ChartCard>

          <Card className="mt-4">
            <h2 className="font-semibold">So wird gerechnet</h2>
            <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 text-sm text-muted">
              <li>Grundlage ist der Verbrauch, den dein Gerät misst. Handgelenkgeräte messen Kalorien ungenau. Nimm das Ziel als Startwert und passe es nach 2 bis 3 Wochen am Gewicht an.</li>
              <li>Abnehmen: 15 % unter dem Verbrauch, höchstens 500 kcal und nie unter dem Ruheumsatz. Aufbauen: 10 % darüber, höchstens 300 kcal. Diese Grenzen hat die App vorsichtig gewählt.</li>
              <li>Protein: 1.4 bis 2 g pro kg Körpergewicht ab zwei Trainings pro Woche.</li>
            </ul>
            <p className="mt-4 max-w-prose text-sm">
              Das ersetzt keine Beratung. Nutze die Zahlen nicht in Schwangerschaft und Stillzeit, bei einer Krankheit oder wenn du eine Essstörung hast oder hattest. Sprich dann mit einer Fachperson.
            </p>
            <Sources
              items={[
                { label: "Ruheumsatz, Mifflin-St Jeor", href: "https://msdmanuals.com/medical-calculators/MifflinStJeor.htm" },
                { label: "Protein, ISSN 2017", href: "https://pubmed.ncbi.nlm.nih.gov/28642676/" },
                { label: "Genauigkeit von Wearables", href: "https://pubmed.ncbi.nlm.nih.gov/28538708/" },
                { label: "Energieüberschuss, Slater 2019", href: "https://www.frontiersin.org/articles/10.3389/fnut.2019.00131/full" },
              ]}
            />
          </Card>
        </>
      )}
    </>
  );
}

const formatWeight = (kg: number) => `${formatValue(kg, "signed1")} kg`;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

function Macro({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3.5">
      <dt>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </dt>
      <dd className="shrink-0 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
