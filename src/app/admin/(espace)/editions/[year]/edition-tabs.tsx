"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

export type TabDef = { id: string; label: string; badge?: number; content: ReactNode };

/** Blocs qui vivent dans un onglet : #poule ouvre l'onglet Matchs, #infos ouvre Réglages, etc. */
const SECTION_TAB: Record<string, string> = {
  finale: "matchs",
  "demi-finales": "matchs",
  poule: "matchs",
  infos: "reglages",
};

/** Onglets de la page d'édition. L'adresse (#matchs, #poule…) ouvre le bon onglet et fait défiler jusqu'au bloc. */
export function EditionTabs({ tabs }: { tabs: TabDef[] }) {
  const ids = tabs.map((t) => t.id);
  const key = ids.join("|");
  const [active, setActive] = useState(ids[0]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const list = key.split("|");
    const sync = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const tab = list.includes(hash) ? hash : SECTION_TAB[hash];
      if (!tab) return;
      setActive(tab);
      if (tab !== hash) {
        requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [key]);

  const select = (index: number, focus = false) => {
    const id = ids[index];
    setActive(id);
    // replaceState : pas de défilement ni d'événement hashchange, mais l'adresse suit l'onglet.
    history.replaceState(null, "", `#${id}`);
    if (focus) refs.current[index]?.focus();
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const current = ids.indexOf(active);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = (current + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length;
      select(next, true);
    }
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label="Sections de l'édition"
        onKeyDown={onKeyDown}
        className="sticky top-15.25 z-20 -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line bg-bg/95 px-4 backdrop-blur scrollbar-none"
      >
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={t.id}
              tabIndex={on ? 0 : -1}
              onClick={() => select(i)}
              className={`relative flex min-h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold transition-colors ${
                on ? "text-ink" : "text-ink-soft hover:text-ink"
              }`}
            >
              {t.label}
              {!!t.badge && <span className="rounded-full bg-gold px-1.5 text-xs font-bold text-night">{t.badge}</span>}
              {on && <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-teal" />}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={t.id} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active} className="scroll-mt-32">
          {t.content}
        </div>
      ))}
    </div>
  );
}
