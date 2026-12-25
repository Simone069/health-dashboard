import { HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_ERRORS } from "@/lib/messages";
import { configProblems, isDemo } from "@/lib/server/config";

export const metadata: Metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (isDemo()) redirect("/");
  if (configProblems().length) redirect("/setup");
  const { error } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-white/6 bg-surface p-8 text-center">
        <HeartPulse size={30} className="mx-auto text-heart" aria-hidden />
        <h1 className="mt-5 text-xl font-semibold tracking-tight">Health Dashboard</h1>
        <p className="mt-2 text-sm text-muted">Melde dich mit deinem freigeschalteten Google-Konto an.</p>
        {typeof error === "string" && (
          <p role="alert" className="mt-5 rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-left text-sm">
            {AUTH_ERRORS[error] ?? AUTH_ERRORS.google}
          </p>
        )}
        {/* Route Handler: normaler Link, darf nicht vorab geladen werden */}
        <a href="/api/auth/login" className="mt-6 block rounded-xl bg-ink px-4 py-3 text-sm font-medium text-page">
          Mit Google anmelden
        </a>
      </div>
    </main>
  );
}
