"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AdminIcon } from "../../../admin-icons";

export type RosterItem = {
  id: number;
  name: string;
  position: string | null;
  captain: boolean;
  starter: boolean;
  photo: string | null;
  color: string;
  /** Formulaire du joueur (rendu côté serveur) avec son bouton de suppression. */
  form: ReactNode;
};

type Filter = "all" | "starter" | "nophoto";

const NEW = "nouveau-joueur";
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/**
 * Effectif de la promo : cartes avec photo, recherche et filtres. Un tiroir s'ouvre sur un joueur
 * (ou sur « nouveau joueur »). L'adresse #joueur-12 ouvre directement sa fiche, comme la recherche Ctrl K.
 */
export function RosterBrowser({
  items,
  addForm,
  withoutPhoto,
}: {
  items: RosterItem[];
  addForm: ReactNode;
  withoutPhoto: number;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);

  const close = useCallback(() => {
    setOpen(null);
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  useEffect(() => {
    const sync = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      if (h === NEW) setOpen(NEW);
      else if (items.some((p) => `joueur-${p.id}` === h)) setOpen(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [items]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const shown = useMemo(() => {
    const words = fold(q).trim().split(/\s+/).filter(Boolean);
    return items.filter(
      (p) =>
        (filter === "all" || (filter === "starter" ? p.starter : !p.photo)) &&
        words.every((w) => fold(`${p.name} ${p.position ?? ""}`).includes(w)),
    );
  }, [items, q, filter]);

  const current = open && open !== NEW ? items.find((p) => `joueur-${p.id}` === open) : undefined;
  const title = open === NEW ? "Nouveau joueur" : (current?.name ?? "Joueur");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Chercher un joueur</span>
          <AdminIcon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Chercher dans l'effectif…"
            className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none focus:border-teal"
          />
        </label>
        <div role="group" aria-label="Filtrer" className="flex gap-1 rounded-xl border border-line bg-surface p-1">
          {(
            [
              ["all", "Tous"],
              ["starter", "5 de départ"],
              ["nophoto", `Sans photo${withoutPhoto ? ` · ${withoutPhoto}` : ""}`],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter === v}
              onClick={() => setFilter(v)}
              className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${filter === v ? "bg-teal-soft text-ink" : "text-ink-soft hover:text-ink"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {shown.map((p) => (
          <li key={p.id}>
            <button
              id={`joueur-${p.id}`}
              type="button"
              onClick={() => setOpen(`joueur-${p.id}`)}
              className="flex w-full scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition hover:-translate-y-0.5 hover:border-teal"
            >
              <span className="relative block aspect-4/5 w-full" style={{ background: p.color }}>
                {p.photo ? (
                  <Image src={p.photo} alt="" fill sizes="(min-width: 768px) 25vw, 50vw" className="object-cover object-top" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center font-display text-4xl font-bold text-white/75">
                    {initials(p.name)}
                  </span>
                )}
              </span>
              <span className="flex flex-col gap-1 p-3">
                <span className="font-semibold">{p.name}</span>
                <span className="text-sm text-ink-soft">{p.position ?? "Poste non précisé"}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {p.captain && <Chip tone="gold">Capitaine</Chip>}
                  {p.starter && <Chip tone="teal">5 de départ</Chip>}
                  {!p.photo && <Chip tone="muted">Sans photo</Chip>}
                </span>
              </span>
            </button>
          </li>
        ))}
        {filter === "all" && !q && (
          <li>
            <button
              type="button"
              onClick={() => setOpen(NEW)}
              className="flex min-h-56 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-semibold text-teal hover:border-teal"
            >
              <AdminIcon name="plus" />
              Ajouter un joueur
            </button>
          </li>
        )}
      </ul>

      {shown.length === 0 && (
        <p className="text-sm text-ink-soft">
          Personne ne correspond dans cette promo. Le joueur est peut-être dans une autre promo : utilise la recherche (Ctrl K).
        </p>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button type="button" aria-label="Fermer" onClick={close} className="absolute inset-0 bg-night/50 backdrop-blur-sm" />
          <aside role="dialog" aria-modal="true" aria-label={title} className="relative flex h-full w-full max-w-md flex-col bg-surface shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="font-display text-xl font-bold uppercase">{title}</h2>
              <button
                type="button"
                onClick={close}
                aria-label="Fermer"
                className="grid size-11 place-items-center rounded-lg text-ink-soft hover:bg-surface-2 hover:text-ink"
              >
                <AdminIcon name="x" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto p-5">{open === NEW ? addForm : (current?.form ?? null)}</div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Chip({ tone, children }: { tone: "gold" | "teal" | "muted"; children: ReactNode }) {
  const cls = {
    gold: "bg-gold/25 text-ink",
    teal: "bg-teal-soft text-teal",
    muted: "bg-surface-2 text-ink-soft",
  }[tone];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}
