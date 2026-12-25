"use client";

import { Activity, ChartColumn, HeartPulse, LayoutGrid, Moon, Plug } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/sleep", label: "Sleep", icon: Moon },
  { href: "/recovery", label: "Recovery", icon: HeartPulse },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/connection", label: "Verbindung", icon: Plug },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hauptnavigation" className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              active ? "bg-raised font-medium text-ink" : "text-muted hover:bg-surface hover:text-ink"
            }`}
          >
            <Icon size={18} strokeWidth={1.75} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
