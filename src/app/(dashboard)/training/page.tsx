import type { Metadata } from "next";
import Link from "next/link";
import { FormResult, LEVEL_ICON, RangeRow, SchemaHint, Sources, WeekStrip } from "@/components/coach";
import { FocusSelect } from "@/components/focus-select";
import { PlanForm } from "@/components/plan-form";
import { Card, EmptyState, MiniStat, PageHeader } from "@/components/ui";
import { reviewPlan } from "@/lib/coach/training";
import { durationMinutes } from "@/lib/data/aggregate";
import { formatDay, formatMinutes, formatValue, relativeDay } from "@/lib/format";
import { getCoach } from "@/lib/server/coach";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Training" };

export default async function TrainingPage({ searchParams }: PageProps<"/training">) {
  const params = await searchParams;
  const { user, today, yesterday } = await getContext();
  const c = await getCoach();
  const Icon = LEVEL_ICON[c.readiness.level];
  const strength = c.sessions.filter((s) => s.kind === "strength").slice(0, 8);
  const hints = c.profile.plan ? reviewPlan(c.profile.plan) : [];

  return (
    <>
      <PageHeader title="Training" subtitle="Dein Split, deine Erholung und was heute passt" />
      <FormResult params={params} />

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <h2 className="text-sm text-muted">Empfehlung für heute</h2>
          <p className="mt-2 flex items-start gap-3 text-2xl font-bold tracking-tight">
            <Icon size={26} className="mt-1 shrink-0" aria-hidden />
            {c.advice.title}
          </p>
          <p className="mt-2 max-w-prose text-sm text-muted">{c.advice.text}</p>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {c.readiness.signals.map((s) => <RangeRow key={s.key} signal={s} />)}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Das helle Feld ist dein üblicher Bereich (bei Schlaf 7 bis 9 Stunden), der Strich dein aktueller Wert. Ein auffälliges Zeichen bedeutet locker trainieren, ab zwei wird ein Ruhetag
            empfohlen. Das ist eine Faustregel und keine medizinische Beurteilung. Trainiere nicht mit Fieber oder Schmerzen.
          </p>
        </Card>

        <Card className="xl:col-span-2">
          <h2 className="text-sm text-muted">Dein Split der letzten 4 Wochen</h2>
          {c.split ? (
            <>
              <p className="mt-2 text-2xl font-bold tracking-tight">{c.split.name}</p>
              <p className="mt-2 text-sm text-muted">{c.split.detail}</p>
              <dl className="mt-5 grid grid-cols-3 gap-3">
                <MiniStat label="Trainings pro Woche" value={c.split.sessionsPerWeek} format="decimal1" />
                <MiniStat label="Davon Kraft" value={c.split.strengthPerWeek} format="decimal1" />
                <MiniStat label="Freie Tage pro Woche" value={c.split.restDaysPerWeek} format="decimal1" />
              </dl>
              <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
                {c.split.counts.map((k) => (
                  <li key={k.label} className="flex justify-between gap-4 py-2.5">
                    <span className="text-muted">{k.label}</span>
                    <span className="tabular-nums">{formatValue(k.perWeek, "decimal1")} × pro Woche</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title="Noch kein Split erkennbar" hint="In den letzten 4 Wochen hat Google kein Training aufgezeichnet." />
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="mb-4 font-semibold">Diese Woche</h2>
        <WeekStrip plan={c.profile.plan} sessions={c.sessions} today={today} />
      </Card>

      <h2 className="section-title">Pause pro Muskelgruppe</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {c.muscles.map((m) => (
          <Card key={m.key}>
            <h3 className="font-semibold">{m.label}</h3>
            <p className="text-sm text-muted">{m.detail}</p>
            <p className="mt-4 text-xl font-semibold">
              {m.last === null ? "Keine Angabe" : m.uncertain ? "Unklar" : m.ready ? "Bereit" : `Pause bis ${formatDay(m.readyOn!, "weekday")}`}
            </p>
            <p className="mt-1 text-sm text-muted">
              {m.last === null ? "Keine zugeordnete Einheit in den letzten 6 Wochen" : m.uncertain ? "Ordne zuerst deine letzte Krafteinheit zu" : `Zuletzt ${m.daysAgo === 0 ? "heute" : m.daysAgo === 1 ? "gestern" : `vor ${m.daysAgo} Tagen`}`}
            </p>
          </Card>
        ))}
      </div>
      <Card className="mt-4">
        <h3 className="font-semibold">So lange solltest du pausieren</h3>
        <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Zwischen zwei Einheiten für dieselbe Muskelgruppe: etwa 48 Stunden.</li>
          <li>Zwischen zwei Sätzen: mehr als 60 Sekunden. Über 90 Sekunden bringt für den Muskelaufbau kaum mehr.</li>
          <li>Pro Woche: mindestens ein Tag ganz ohne Training. Das ist eine Faustregel dieser App.</li>
        </ul>
        <Sources
          items={[
            { label: "ACSM 2011, Übersicht (48 Stunden)", href: "https://www.unm.edu/~lkravitz/Article%20folder/ACSMGuidelinesUNM.pdf" },
            { label: "ACSM 2026 (2 Tage pro Muskelgruppe)", href: "https://acsm.org/resistance-training-guidelines-update-2026/" },
            { label: "Satzpausen, Meta-Analyse 2024", href: "https://pubmed.ncbi.nlm.nih.gov/39205815/" },
          ]}
        />
      </Card>

      {!c.available ? (
        <div className="mt-4"><SchemaHint /></div>
      ) : (
        <>
          <h2 className="section-title">Krafteinheiten zuordnen</h2>
          <Card>
            <p className="max-w-prose text-sm text-muted">
              Google speichert nur «Krafttraining». Wähle hier den Schwerpunkt, oder schreibe in der Google-Health-App «Push», «Pull» oder «Beine» in die Notiz. Dann übernimmt die Synchronisation das.
            </p>
            {strength.length ? (
              <ul className="mt-3 divide-y divide-line">
                {strength.map((s) => (
                  <li key={s.activity.id} className="flex items-center justify-between gap-4 py-2.5">
                    <Link href={`/activity/${encodeURIComponent(s.activity.id)}`} className="min-w-0 rounded-lg">
                      <span className="block truncate text-sm font-medium">{relativeDay(s.activity.localDate, today, yesterday)}</span>
                      <span className="block truncate text-xs text-muted">{s.activity.name}, {formatMinutes(durationMinutes(s.activity))}</span>
                    </Link>
                    <FocusSelect key={`${s.activity.id}-${s.focus}`} activityId={s.activity.id} focus={s.focus} disabled={!user} label={`Schwerpunkt am ${formatDay(s.activity.localDate, "long")}`} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Kein Krafttraining" hint="In den letzten 6 Wochen wurde keine Krafteinheit aufgezeichnet." />
            )}
          </Card>

          <h2 className="section-title">Wochenplan</h2>
          <Card>
            {hints.length > 0 && (
              <ul className="mb-5 list-disc space-y-1.5 pl-5 text-sm">
                {hints.map((h) => <li key={h}>{h}</li>)}
              </ul>
            )}
            {c.profile.plan && !hints.length && <p className="mb-5 text-sm">Dein Plan deckt alle Muskelgruppen zweimal ab und lässt genug Pause.</p>}
            <PlanForm key={c.profile.plan?.join()} plan={c.profile.plan} disabled={!user} />
            {!user && <p className="mt-3 text-sm text-muted">Im Demo-Modus kannst du nichts speichern.</p>}
          </Card>
        </>
      )}
    </>
  );
}
