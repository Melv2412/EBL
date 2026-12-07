"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

export type TabDef = { id: string; label: string; badge?: number; content: ReactNode };

type Config = {
  ids: string[];
  /** Ancre d'un bloc → onglet qui le contient (#poule ouvre « matchs »). */
  anchors: Record<string, string>;
  /** Début d'ancre → onglet (#joueur-12 ouvre « effectif »). */
  prefixes: Record<string, string>;
};

/**
 * Onglets d'une page d'admin. L'adresse suit l'onglet affiché (#matchs, #identite…) et une ancre
 * de bloc ouvre l'onglet qui la contient puis fait défiler jusqu'à elle.
 */
export function AdminTabs({
  tabs,
  label,
  anchors = {},
  prefixes = {},
}: {
  tabs: TabDef[];
  label: string;
  anchors?: Record<string, string>;
  prefixes?: Record<string, string>;
}) {
  const ids = tabs.map((t) => t.id);
  // Une seule chaîne : les effets ne se relancent que si la configuration change vraiment.
  const key = JSON.stringify({ ids, anchors, prefixes } satisfies Config);
  const [active, setActive] = useState(ids[0]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const cfg = JSON.parse(key) as Config;
    const sync = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const prefix = Object.keys(cfg.prefixes).find((p) => hash.startsWith(p));
      const tab = cfg.ids.includes(hash) ? hash : (cfg.anchors[hash] ?? (prefix ? cfg.prefixes[prefix] : undefined));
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
        aria-label={label}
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
