import type { Metadata } from "next";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Verbindung" };

export default function ConnectionPage() {
  return (
    <>
      <PageHeader title="Verbindung" subtitle="Google Health und Synchronisation" />
      <Card>
        <EmptyState title="Noch nicht verbunden" hint="Im Demo-Modus besteht keine Verbindung zu Google Health." />
      </Card>
    </>
  );
}
