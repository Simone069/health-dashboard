import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { configProblems, isDemo } from "@/lib/server/config";

export const metadata: Metadata = { title: "Einrichtung" };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  const problems = isDemo() ? [] : configProblems();
  if (!problems.length) redirect("/");
  return (
    <main className="mx-auto max-w-xl p-6 pt-20">
      <h1 className="text-2xl font-semibold tracking-tight">Einrichtung unvollständig</h1>
      <p className="mt-2 text-muted">
        Diese Umgebungsvariablen musst du noch setzen, lokal in <code>.env.local</code> oder in Vercel unter Settings, Environment
        Variables. Die Anleitung steht im README.
      </p>
      <ul className="mt-6 divide-y divide-line rounded-2xl border border-white/6 bg-surface px-5">
        {problems.map((p) => (
          <li key={p} className="py-3 font-mono text-sm">{p}</li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">
        Mit <code>DEMO_MODE=true</code> siehst du die Oberfläche mit gekennzeichneten Beispieldaten.
      </p>
    </main>
  );
}
