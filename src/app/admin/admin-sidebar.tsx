"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "./actions";
import { AdminIcon, type AdminIconName } from "./admin-icons";
import { openSearch } from "./command-palette";

type Item = { href: string; label: string; short: string; icon: AdminIconName; active: (path: string) => boolean };

function buildNav(season: { year: number; label: string } | null) {
  const seasonHref = season ? `/admin/editions/${season.year}` : null;
  const inSeason = (p: string) => !!seasonHref && (p === seasonHref || p.startsWith(`${seasonHref}/`));
  const main: Item[] = [
    { href: "/admin", label: "Tableau de bord", short: "Accueil", icon: "dashboard", active: (p) => p === "/admin" },
    ...(season
      ? [{ href: seasonHref!, label: `Saison ${season.label}`, short: "Saison", icon: "season" as const, active: inSeason }]
      : []),
    {
      href: "/admin/editions",
      label: "Éditions",
      short: "Éditions",
      icon: "trophy",
      active: (p) => p.startsWith("/admin/editions") && !inSeason(p),
    },
    { href: "/admin/promos", label: "Promos et joueurs", short: "Promos", icon: "users", active: (p) => p.startsWith("/admin/promos") },
    { href: "/admin/hall-of-fame", label: "Hall of Fame", short: "Légendes", icon: "star", active: (p) => p.startsWith("/admin/hall-of-fame") },
    { href: "/admin/accueil", label: "Page d'accueil du site", short: "Page d'accueil", icon: "home", active: (p) => p.startsWith("/admin/accueil") },
  ];
  const follow: Item[] = [
    { href: "/admin/historique", label: "Historique", short: "Historique", icon: "history", active: (p) => p.startsWith("/admin/historique") },
    { href: "/admin/compte", label: "Mon compte", short: "Compte", icon: "account", active: (p) => p.startsWith("/admin/compte") },
  ];
  return { main, follow };
}

/** Entrées de la barre du bas sur mobile (4 + « Plus »), le reste va dans le panneau « Plus ». */
const TABBAR = ["/admin", "season", "/admin/promos", "/admin/editions"];

/**
 * Menu de l'espace admin, en accent doré pour le distinguer du site public.
 * Ordinateur : rail d'icônes à gauche qui se déplie au survol (ou au clavier) par-dessus le contenu.
 * Mobile : barre du bas (5 entrées au plus) et un panneau « Plus » pour le reste.
 */
export function AdminSidebar({
  username,
  season,
  badges = {},
}: {
  username: string;
  season: { year: number; label: string } | null;
  /** Compteurs du menu par lien : matchs à saisir, candidats au Hall of Fame. */
  badges?: Record<string, number>;
}) {
  const pathname = usePathname();
  const icon = (item: Item) => {
    const n = badges[item.href] ?? 0;
    return (
      <span className="relative shrink-0">
        <AdminIcon name={item.icon} />
        {n > 0 && (
          <span className="absolute -right-2 -top-1.5 min-w-4 rounded-full bg-gold px-1 text-center text-[0.65rem] font-bold leading-4 text-night">
            {n}
            <span className="sr-only"> à traiter</span>
          </span>
        )}
      </span>
    );
  };
  const { main, follow } = buildNav(season);
  // La barre du bas est rendue directement dans <body> : l'animation des pages (template.tsx)
  // ne doit pas l'entraîner, sinon elle quitte le bas de l'écran sur iPhone.
  const [mounted, setMounted] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setMore(false), [pathname]);
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMore(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [more]);

  const all = [...main, ...follow];
  const tabs = TABBAR.map((key) => all.find((i) => (key === "season" ? i.icon === "season" : i.href === key))).filter(
    (i): i is Item => !!i,
  );
  const rest = all.filter((i) => !tabs.includes(i));
  const restActive = rest.some((i) => i.active(pathname));

  const railLink = (item: Item) => {
    const active = item.active(pathname);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          title={item.label}
          className={`relative flex items-center gap-4 whitespace-nowrap px-5 py-3 text-sm font-medium transition-colors ${
            active ? "bg-white/5 text-gold" : "text-white/70 hover:bg-white/5 hover:text-white"
          }`}
        >
          {active && <span aria-hidden className="absolute inset-y-1 left-0 w-1 rounded-r bg-gold" />}
          {icon(item)}
          <Fade>{item.label}</Fade>
        </Link>
      </li>
    );
  };

  const tabCls = (active: boolean) =>
    `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[0.7rem] font-medium ${
      active ? "text-gold" : "text-white/60"
    }`;

  return (
    <>
      <aside className="group sticky top-[61px] z-30 hidden h-[calc(100dvh-61px)] w-16 shrink-0 self-start md:block">
        <nav
          aria-label="Menu admin"
          className="absolute inset-y-0 left-0 flex w-16 flex-col overflow-hidden border-r border-white/10 bg-night py-4 text-white transition-[width,box-shadow] duration-300 ease-[cubic-bezier(0.3,0.7,0.2,1)] group-focus-within:w-64 group-focus-within:shadow-2xl group-hover:w-64 group-hover:shadow-2xl"
        >
          <p className="mb-4 flex h-6 items-center whitespace-nowrap px-5 font-display text-sm font-bold uppercase tracking-[0.2em] text-gold">
            <span className="w-6 text-center">A</span>
            <Fade>dmin EBL</Fade>
          </p>
          <button
            type="button"
            onClick={openSearch}
            title="Rechercher (Ctrl K)"
            className="mb-2 flex items-center gap-4 whitespace-nowrap px-5 py-3 text-left text-sm font-medium text-white/70 transition-colors hover:bg-white/5 hover:text-white"
          >
            <AdminIcon name="search" />
            <Fade>
              Rechercher <kbd className="ml-2 rounded border border-white/20 px-1.5 text-xs text-white/50">Ctrl K</kbd>
            </Fade>
          </button>
          <ul className="flex flex-col gap-1">{main.map(railLink)}</ul>
          <p className="mt-4 whitespace-nowrap px-5 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-white/40">
            <span aria-hidden className="inline-block w-6 border-t border-white/20 align-middle group-focus-within:hidden group-hover:hidden" />
            <Fade>Suivi</Fade>
          </p>
          <ul className="flex flex-1 flex-col gap-1">{follow.map(railLink)}</ul>
          <form action={signOut} className="border-t border-white/10 pt-2">
            <button
              title={`Se déconnecter (${username})`}
              className="flex w-full items-center gap-4 whitespace-nowrap px-5 py-3 text-left text-sm text-white/60 transition-colors hover:bg-white/5 hover:text-white"
            >
              <AdminIcon name="logout" />
              <Fade>
                Déconnexion
                <span className="block truncate text-xs text-white/65">{username}</span>
              </Fade>
            </button>
          </form>
        </nav>
      </aside>

      {mounted &&
        createPortal(
          <>
            {more && (
              <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Plus de pages">
                <button aria-label="Fermer" className="absolute inset-0 bg-night/50" onClick={() => setMore(false)} />
                <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-night px-2 pb-[calc(env(safe-area-inset-bottom)+4.5rem)] pt-3 text-white shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMore(false);
                      openSearch();
                    }}
                    className="flex min-h-12 w-full items-center gap-4 rounded-xl px-4 text-left text-sm font-medium text-white/80"
                  >
                    <AdminIcon name="search" />
                    Rechercher
                  </button>
                  <ul>
                    {rest.map((item) => {
                      const active = item.active(pathname);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={`flex min-h-12 items-center gap-4 rounded-xl px-4 text-sm font-medium ${
                              active ? "bg-white/5 text-gold" : "text-white/80"
                            }`}
                          >
                            {icon(item)}
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  <form action={signOut} className="mt-1 border-t border-white/10 pt-1">
                    <button className="flex min-h-12 w-full items-center gap-4 rounded-xl px-4 text-left text-sm text-white/60">
                      <AdminIcon name="logout" />
                      Déconnexion <span className="truncate text-xs text-white/50">({username})</span>
                    </button>
                  </form>
                </div>
              </div>
            )}
            <nav
              aria-label="Menu admin"
              data-admin-tabbar
              className="fixed inset-x-0 bottom-0 z-50 flex border-t border-white/10 bg-night pb-[env(safe-area-inset-bottom)] text-white md:hidden"
            >
              {tabs.map((item) => {
                const active = item.active(pathname) && !more;
                return (
                  <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={tabCls(active)}>
                    {active && <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-b bg-gold" />}
                    {icon(item)}
                    {item.short}
                  </Link>
                );
              })}
              <button aria-expanded={more} onClick={() => setMore((v) => !v)} className={tabCls(more || restActive)}>
                {(more || restActive) && <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-b bg-gold" />}
                <AdminIcon name={more ? "x" : "more"} />
                Plus
              </button>
            </nav>
          </>,
          document.body,
        )}
    </>
  );
}

/** Libellé masqué quand le rail est replié. */
function Fade({ children }: { children: React.ReactNode }) {
  return (
    <span className="min-w-0 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
      {children}
    </span>
  );
}
