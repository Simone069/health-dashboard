"use client";

import { Activity, ChartColumn, Dumbbell, Ellipsis, HeartPulse, LayoutGrid, Moon, Plug, User, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { href: string; label: string; icon: LucideIcon };
const HEALTH: Item[] = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/sleep", label: "Sleep", icon: Moon },
  { href: "/recovery", label: "Recovery", icon: HeartPulse },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
];
const COACH: Item[] = [
  { href: "/training", label: "Training", icon: Dumbbell },
  { href: "/nutrition", label: "Ernährung", icon: Utensils },
];
const ACCOUNT: Item[] = [
  { href: "/profile", label: "Profil", icon: User },
  { href: "/connection", label: "Verbindung", icon: Plug },
];
const TABS = [HEALTH[0], COACH[0], COACH[1], HEALTH[2]];
const MORE = [HEALTH[1], HEALTH[3], HEALTH[4], ...ACCOUNT];

const useIsActive = () => {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
};

/** Seitenleiste ab 1024 px */
export function Sidebar() {
  const isActive = useIsActive();
  return (
    <nav aria-label="Hauptnavigation" className="flex flex-col gap-5">
      {[{ title: "Gesundheit", items: HEALTH }, { title: "Coach", items: COACH }, { title: "Konto", items: ACCOUNT }].map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-xs font-medium text-muted">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((i) => <li key={i.href}><Row item={i} active={isActive(i.href)} /></li>)}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Row({ item: { href, label, icon: Icon }, active, onClick }: { item: Item; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-base transition-colors ${active ? "bg-white/12 font-semibold" : "text-ink hover:bg-white/6"}`}
    >
      <Icon size={20} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
      {label}
    </Link>
  );
}

/** Schwebende Tab-Leiste für schmale Fenster. «Mehr» öffnet die übrigen Seiten. */
export function TabBar() {
  const isActive = useIsActive();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const tab = (active: boolean) =>
    `flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-[20px] text-[0.6875rem] font-medium ${active ? "bg-white/14 text-ink" : "text-muted"}`;
  const moreActive = MORE.some((i) => isActive(i.href));

  return (
    <nav ref={root} aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-20 mx-auto w-[min(92%,25rem)] lg:hidden">
      {open && (
        <ul id="more-pages" className="mb-2 space-y-0.5 rounded-[22px] bg-raised p-2 shadow-lg shadow-black/40">
          {MORE.map((i) => <li key={i.href}><Row item={i} active={isActive(i.href)} onClick={() => setOpen(false)} /></li>)}
        </ul>
      )}
      <ul className="glass grid grid-cols-5 gap-1 rounded-[28px] p-1">
        {TABS.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} onClick={() => setOpen(false)} aria-current={isActive(href) ? "page" : undefined} className={tab(isActive(href))}>
              <Icon size={21} strokeWidth={1.9} aria-hidden />
              {label}
            </Link>
          </li>
        ))}
        <li>
          <button ref={button} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="more-pages" className={tab(moreActive)}>
            <Ellipsis size={21} strokeWidth={1.9} aria-hidden />
            Mehr
          </button>
        </li>
      </ul>
    </nav>
  );
}
