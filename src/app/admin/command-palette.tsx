"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AdminIcon, type AdminIconName } from "./admin-icons";

export type SearchItem = {
  /** Groupe affiché : Actions, Pages, Éditions, Promos, Joueurs. */
  group: string;
  label: string;
  hint?: string;
  href: string;
  icon: AdminIconName;
  /** Texte en plus pour la recherche (code de promo, surnom, année…). */
  keywords?: string;
  photo?: string | null;
};

const OPEN_EVENT = "admin:search";

/** Ouvre la recherche depuis n'importe quel bouton. */
export function openSearch() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Retire accents et majuscules pour une recherche tolérante. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const GROUP_ORDER = ["Actions", "Pages", "Éditions", "Promos", "Joueurs"];
const MAX_PER_GROUP = 6;

/** Score simple : tous les mots doivent être trouvés ; un début de mot compte plus. */
function score(item: { text: string; label: string }, words: string[]) {
  let total = 0;
  for (const w of words) {
    const i = item.text.indexOf(w);
    if (i < 0) return -1;
    total += i === 0 ? 3 : item.text[i - 1] === " " ? 2 : 1;
  }
  if (fold(item.label).startsWith(words.join(" "))) total += 5;
  return total;
}

/** Recherche globale de l'admin : Ctrl K (ou ⌘ K), flèches, Entrée, Échap. */
export function CommandPalette({ items }: { items: SearchItem[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const indexed = useMemo(
    () => items.map((it) => ({ ...it, text: fold(`${it.label} ${it.hint ?? ""} ${it.keywords ?? ""}`) })),
    [items],
  );

  const results = useMemo(() => {
    const words = fold(q).trim().split(/\s+/).filter(Boolean);
    const pool = words.length
      ? indexed
          .map((it) => ({ it, s: score(it, words) }))
          .filter((x) => x.s >= 0)
          .sort((a, b) => b.s - a.s)
          .map((x) => x.it)
      : indexed.filter((it) => it.group === "Actions" || it.group === "Pages");
    const groups = GROUP_ORDER.map((g) => ({ group: g, items: pool.filter((it) => it.group === g).slice(0, MAX_PER_GROUP) })).filter(
      (g) => g.items.length > 0,
    );
    return { groups, flat: groups.flatMap((g) => g.items) };
  }, [q, indexed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setQ("");
      setActive(0);
      requestAnimationFrame(() => input.current?.focus());
    } else {
      returnFocus.current?.focus?.();
    }
  }, [open]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const go = (href: string) => {
    setOpen(false);
    const [path, hash] = href.split("#");
    // Même page : on change seulement l'ancre, ce qui déclenche OpenFromHash.
    if (hash && path === pathname) window.location.hash = hash;
    else router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = results.flat.length;
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      setActive((i) => (i + 1) % n);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      setActive((i) => (i - 1 + n) % n);
    } else if (e.key === "Enter" && results.flat[active]) {
      e.preventDefault();
      go(results.flat[active].href);
    }
  };

  let i = -1;
  return (
    <div className="fixed inset-0 z-60 flex items-start justify-center px-3 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Recherche">
      <button aria-label="Fermer la recherche" className="absolute inset-0 bg-night/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="relative flex max-h-[75vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <AdminIcon name="search" size={20} className="text-ink-soft" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Joueur, promo, saison, action…"
            className="min-h-14 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-soft"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-search-results"
            aria-activedescendant={results.flat[active] ? `admin-search-${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="hidden rounded border border-line px-1.5 py-0.5 text-xs text-ink-soft sm:block">Échap</kbd>
        </div>
        <ul ref={list} id="admin-search-results" role="listbox" className="overflow-y-auto overscroll-contain py-2">
          {results.flat.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-soft">Aucun résultat pour « {q} ».</li>}
          {results.groups.map((g) => (
            <li key={g.group} role="presentation">
              <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">{g.group}</p>
              <ul role="presentation">
                {g.items.map((it) => {
                  i++;
                  const idx = i;
                  const on = idx === active;
                  return (
                    <li
                      key={`${it.group}-${it.href}-${it.label}`}
                      id={`admin-search-${idx}`}
                      data-i={idx}
                      role="option"
                      aria-selected={on}
                      onMouseMove={() => setActive(idx)}
                      onClick={() => go(it.href)}
                      className={`mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 ${on ? "bg-teal-soft text-ink" : ""}`}
                    >
                      {it.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.photo} alt="" className="size-7 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${on ? "bg-teal text-white" : "bg-surface-2 text-ink-soft"}`}>
                          <AdminIcon name={it.icon} size={16} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{it.label}</span>
                      {it.hint && <span className="shrink-0 text-xs text-ink-soft">{it.hint}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
        <p className="hidden gap-4 border-t border-line px-4 py-2 text-xs text-ink-soft sm:flex">
          <span>↑ ↓ pour choisir</span>
          <span>Entrée pour ouvrir</span>
          <span className="ml-auto">Ctrl K pour fermer</span>
        </p>
      </div>
    </div>
  );
}

/** Bouton « Rechercher » qui affiche le raccourci clavier. */
export function SearchButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={openSearch}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-teal ${className}`}
    >
      <AdminIcon name="search" size={18} />
      Rechercher
      <kbd className="hidden rounded border border-line px-1.5 text-xs font-normal text-ink-soft sm:inline">Ctrl K</kbd>
    </button>
  );
}

/**
 * Ouvre et fait défiler jusqu'au bloc visé par l'ancre (#joueur-12) : la recherche mène ainsi
 * directement à la fiche d'un joueur, même repliée dans un <details>.
 */
export function OpenFromHash() {
  const pathname = usePathname();
  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) return;
      if (el instanceof HTMLDetailsElement) el.open = true;
      el.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    // Laisse la page se rendre avant de chercher l'élément.
    const t = setTimeout(reveal, 50);
    window.addEventListener("hashchange", reveal);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", reveal);
    };
  }, [pathname]);
  return null;
}
