"use client";

import { useEffect, useRef, useState } from "react";
import { SlidingPill } from "./sliding-pill";

type TabDef = { id: string; label: string; panel: React.ReactNode };

/**
 * Onglets en pilules de la page édition. Les panneaux sont rendus côté serveur et tous présents
 * dans la page (les inactifs sont `hidden`). L'onglet suit l'ancre de l'URL (#poule, #distinctions…).
 */
export function EditionTabs({ tabs }: { tabs: TabDef[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === id)) setActive(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [tabs]);

  const select = (id: string, focus = false) => {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
    if (focus) refs.current[id]?.focus();
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const keys: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    select(tabs[(keys[e.key] + tabs.length) % tabs.length].id, true);
  };

  // Un seul onglet : pas de barre, le contenu directement.
  if (tabs.length === 1) return <>{tabs[0].panel}</>;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10">
      <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <div role="tablist" aria-label="Sections de l'édition" className="relative inline-flex gap-1 rounded-full bg-surface-2 p-1">
          <SlidingPill deps={active} className="rounded-full bg-night" />
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              role="tab"
              id={`tab-${t.id}`}
              aria-controls={`panel-${t.id}`}
              aria-selected={active === t.id}
              tabIndex={active === t.id ? 0 : -1}
              data-tab
              data-active={active === t.id}
              onClick={() => select(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`relative z-10 min-h-11 whitespace-nowrap rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
                active === t.id ? "text-white" : "text-ink-soft hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`panel-${t.id}`}
          aria-labelledby={`tab-${t.id}`}
          hidden={active !== t.id}
          tabIndex={0}
          className="-mx-4 focus-visible:outline-none"
        >
          {t.panel}
        </div>
      ))}
    </div>
  );
}
