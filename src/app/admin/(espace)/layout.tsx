import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/supabase-server";
import { getLeagueData } from "@/lib/data";
import { ALLEBL_FIRST_YEAR } from "@/lib/allebl";
import { getHallOfFame, hallCandidates } from "@/lib/hall-of-fame";
import { buildLeague, currentSeasonYear, levelOf, promoCode, type League } from "@/lib/league";
import type { LeagueData } from "@/lib/types";
import { AdminSidebar } from "../admin-sidebar";
import { CommandPalette, OpenFromHash, type SearchItem } from "../command-palette";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS = { a_completer: "À compléter", en_cours: "En cours", terminee: "Terminée", annulee: "Annulée" } as const;

/** Index de la recherche Ctrl K : actions, pages, éditions, promos et joueurs. */
function searchIndex(league: League, data: LeagueData, season: number | null): SearchItem[] {
  const year = currentSeasonYear();
  const seasonHref = season ? `/admin/editions/${season}` : "/admin/editions";
  const actions: SearchItem[] = [
    { group: "Actions", label: "Saisir un résultat", hint: "Poule", href: `${seasonHref}#poule`, icon: "zap", keywords: "score match mvp forfait" },
    { group: "Actions", label: "Ajouter une distinction", href: `${seasonHref}#distinctions`, icon: "medal", keywords: "mvp dpoy revelation scoreur award" },
    { group: "Actions", label: "Ajouter un joueur", hint: "Choisir la promo", href: "/admin/promos", icon: "users", keywords: "effectif nouveau" },
    { group: "Actions", label: "Créer une édition", href: "/admin/editions", icon: "plus", keywords: "nouvelle saison" },
    { group: "Actions", label: "Changer l'accueil du site", href: "/admin/accueil", icon: "image", keywords: "diaporama mode photos" },
    { group: "Actions", label: "Annuler une modification", href: "/admin/historique", icon: "history", keywords: "restaurer revenir" },
  ];
  if (season && season >= ALLEBL_FIRST_YEAR) {
    actions.push({ group: "Actions", label: "Gérer le vote All-EBL", href: `${seasonHref}/all-ebl`, icon: "vote", keywords: "all star allstar candidats capitaines" });
  }
  const pages: SearchItem[] = [
    { group: "Pages", label: "Tableau de bord", href: "/admin", icon: "dashboard", keywords: "a faire accueil admin" },
    { group: "Pages", label: "Éditions", href: "/admin/editions", icon: "trophy", keywords: "saisons" },
    { group: "Pages", label: "Promos et joueurs", href: "/admin/promos", icon: "users" },
    { group: "Pages", label: "Hall of Fame", href: "/admin/hall-of-fame", icon: "star", keywords: "legendes" },
    { group: "Pages", label: "Page d'accueil du site", href: "/admin/accueil", icon: "home" },
    { group: "Pages", label: "Historique", href: "/admin/historique", icon: "history", keywords: "journal modifications" },
    { group: "Pages", label: "Mon compte", href: "/admin/compte", icon: "account", keywords: "mot de passe" },
    { group: "Pages", label: "Voir le site public", href: "/", icon: "home", keywords: "site" },
  ];
  const editions: SearchItem[] = league.editions.map((e) => ({
    group: "Éditions",
    label: `Saison ${e.label}`,
    hint: e.champion ? `Champion ${promoCode(e.champion)}` : STATUS[e.status],
    href: `/admin/editions/${e.start_year}`,
    icon: "season",
    keywords: `${e.start_year} ${e.start_year + 1} edition`,
  }));
  const promos: SearchItem[] = league.promos.map((p) => {
    const level = levelOf(p, year);
    return {
      group: "Promos",
      label: p.name ? `${promoCode(p)} · ${p.name}` : promoCode(p),
      hint: level ?? undefined,
      href: `/admin/promos/${p.number}`,
      icon: "users",
      photo: p.logo_url,
      keywords: `it ${p.number} promo ${p.entry_year}`,
    };
  });
  const players: SearchItem[] = data.players.map((pl) => {
    const p = league.promo(pl.promo);
    return {
      group: "Joueurs",
      label: pl.full_name,
      hint: [p ? promoCode(p) : `IT${pl.promo}`, pl.is_captain && "capitaine"].filter(Boolean).join(" · "),
      href: `/admin/promos/${pl.promo}#joueur-${pl.id}`,
      icon: "account",
      photo: pl.photo_url,
      keywords: `${p?.name ?? ""} ${pl.position ?? ""}`,
    };
  });
  return [...actions, ...pages, ...editions, ...promos, ...players];
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/connexion");

  // Raccourci « Saison » du menu : l'édition de l'année en cours, sinon la dernière en cours.
  const data = await getLeagueData();
  const league = buildLeague(data);
  const current = league.edition(currentSeasonYear()) ?? league.editions.find((e) => e.status === "en_cours") ?? null;
  const hall = await getHallOfFame();
  const badges: Record<string, number> = {
    "/admin/hall-of-fame": hall.ready ? hallCandidates(league, hall.entries).length : 0,
  };
  if (current) {
    // Matchs déjà programmés mais pas encore joués (poule, demies, finale).
    const series = [...current.poule, ...current.semis, ...(current.final ? [current.final] : [])];
    badges[`/admin/editions/${current.start_year}`] = series.filter((s) => s.winner === null).length;
  }

  return (
    <div className="md:flex" data-admin-space>
      <AdminSidebar
        username={admin.user_metadata.username ?? admin.email ?? "admin"}
        season={current ? { year: current.start_year, label: current.label } : null}
        badges={badges}
      />
      <div className="mx-auto w-full min-w-0 max-w-4xl px-4 py-6">{children}</div>
      <CommandPalette items={searchIndex(league, data, current?.start_year ?? null)} />
      <OpenFromHash />
    </div>
  );
}
