"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AdminIcon } from "../../admin-icons";

export type PromoItem = {
  number: number;
  title: string;
  color: string;
  level: string | null;
  badge: ReactNode;
  players: number;
  captain: string | null;
  noPhoto: number;
  /** Ce qui manque à l'identité : nom, logo, capitaine. */
  missing: string[];
  /** Texte cherché : code, nom de la promo et noms des joueurs. */
  search: string;
  alumni: boolean;
};

type Filter = "all" | "photo" | "ident";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Liste des promos : celles en études en cartes, les anciens repliés. La recherche porte aussi sur
 * les joueurs, et deux filtres montrent ce qui reste à compléter.
 */
export function PromoBrowser({ items, season }: { items: PromoItem[]; season: string }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    const words = fold(q).trim().split(/\s+/).filter(Boolean);
    return items.filter(
      (p) =>
        (filter === "all" || (filter === "photo" ? p.noPhoto > 0 : p.missing.length > 0)) &&
        words.every((w) => fold(p.search).includes(w)),
    );
  }, [items, q, filter]);

  const current = shown.filter((p) => !p.alumni);
  const alumni = shown.filter((p) => p.alumni);
  const narrowed = q.trim() !== "" || filter !== "all";
  const count = (f: Filter) => items.filter((p) => (f === "photo" ? p.noPhoto > 0 : p.missing.length > 0)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">Chercher une promo ou un joueur</span>
          <AdminIcon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Chercher une promo ou un joueur…"
            className="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none focus:border-teal"
          />
        </label>
        <div role="group" aria-label="Filtrer" className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
          {(
            [
              ["all", "Toutes"],
              ["photo", `Photos manquantes · ${count("photo")}`],
              ["ident", `Identité incomplète · ${count("ident")}`],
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

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">
          En études <span className="text-sm font-normal normal-case text-ink-soft">saison {season}</span>
        </h2>
        {current.length === 0 ? (
          <p className="text-sm text-ink-soft">Aucune promo en études ne correspond.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {current.map((p) => (
              <li key={p.number}>
                <Link
                  href={`/admin/promos/${p.number}`}
                  className="relative flex min-h-28 items-start gap-3 overflow-hidden rounded-2xl p-4 text-white transition hover:-translate-y-0.5"
                  style={{ background: `linear-gradient(140deg, ${p.color}, color-mix(in srgb, ${p.color} 55%, black))` }}
                >
                  {p.badge}
                  <span className="min-w-0 flex-1">
                    <b className="block font-display text-lg uppercase leading-tight">{p.title}</b>
                    <span className="block text-xs text-white/80">
                      {p.players} joueur{p.players > 1 ? "s" : ""} · {p.captain ? `capitaine ${p.captain}` : "pas de capitaine"}
                    </span>
                    {(p.noPhoto > 0 || p.missing.length > 0) && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-xs font-semibold text-night">
                        <AdminIcon name={p.missing.length ? "alert" : "camera"} size={14} />
                        {[...p.missing, ...(p.noPhoto ? [`${p.noPhoto} sans photo`] : [])].join(", ")}
                      </span>
                    )}
                  </span>
                  {p.level && (
                    <span className="rounded-md bg-white/15 px-2 py-0.5 font-display text-sm font-bold">{p.level}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">
          Anciens <span className="text-sm font-normal normal-case text-ink-soft">rarement modifiés</span>
        </h2>
        {alumni.length === 0 ? (
          <p className="text-sm text-ink-soft">Aucune promo d&apos;anciens ne correspond.</p>
        ) : (
          // La clé force l'ouverture quand on cherche ou filtre, et le repli sinon.
          <details key={narrowed ? "open" : "closed"} open={narrowed} className="rounded-2xl border border-line bg-surface">
            <summary className="flex min-h-13 cursor-pointer items-center px-4 font-semibold">
              {narrowed ? `${alumni.length} promo${alumni.length > 1 ? "s" : ""} d'anciens` : `Afficher les ${alumni.length} promos d'anciens`}
            </summary>
            <ul className="grid gap-2 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
              {alumni.map((p) => (
                <li key={p.number}>
                  <Link
                    href={`/admin/promos/${p.number}`}
                    className="flex min-h-14 items-center gap-3 rounded-xl border border-line p-2 hover:border-teal"
                  >
                    {p.badge}
                    <span className="min-w-0">
                      <b className="block truncate text-sm">{p.title}</b>
                      <span className="text-xs text-ink-soft">
                        {p.players} joueur{p.players > 1 ? "s" : ""}
                        {p.noPhoto ? ` · ${p.noPhoto} sans photo` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
