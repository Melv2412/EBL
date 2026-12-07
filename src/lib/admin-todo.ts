import { LEVELS, levelOf, promoCode, type EditionView, type League } from "./league";
import { formatWhen, votePhase, type AllEblSettings } from "./allebl";
import type { LeagueData, Series } from "./types";

export type TodoKind = "urgent" | "donnees";
export type TodoIcon = "ball" | "trophy" | "vote" | "users" | "camera" | "star";

export type Todo = {
  id: string;
  kind: TodoKind;
  icon: TodoIcon;
  title: string;
  sub: string;
  href: string;
  cta: string;
};

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const ROUND = { poule: "Poule", demi: "Demi-finale", finale: "Finale", troisieme: "3e place" } as const;

/** Le match devrait être joué : date passée, ou aujourd'hui avec une heure déjà passée. Abidjan est à UTC+0. */
function overdue(date: string | null, time: string | null | undefined, now: Date) {
  if (!date) return false;
  const today = now.toISOString().slice(0, 10);
  if (date < today) return true;
  return date === today && !!time && time.slice(0, 5) <= now.toISOString().slice(11, 16);
}

/** Promos qui jouent cette saison : de la L1 au M2. */
export function studyingPromos(league: League, year: number) {
  return league.promos.filter((p) => {
    const l = levelOf(p, year);
    return l !== null && l !== "Anciens" && (LEVELS as readonly string[]).includes(l);
  });
}

/**
 * Ce qui attend l'admin, calculé à partir des données :
 * matchs passés sans résultat, phase suivante à créer, vote All-EBL, promos et joueurs incomplets, Hall of Fame.
 */
export function adminTodos({
  league,
  data,
  year,
  allebl,
  hallCandidates,
  now = new Date(),
}: {
  league: League;
  data: LeagueData;
  year: number;
  allebl: AllEblSettings[];
  hallCandidates: number | null;
  now?: Date;
}): Todo[] {
  const todos: Todo[] = [];
  const name = (n: number) => {
    const p = league.promo(n);
    return p ? promoCode(p) : `IT${n}`;
  };
  const versus = (s: Series) => `${name(s.promo_a)} contre ${name(s.promo_b)}`;

  for (const e of league.editions.filter((x) => x.status === "en_cours")) {
    const href = `/admin/editions/${e.start_year}`;
    const series = [...e.poule, ...e.semis, ...(e.final ? [e.final] : [])];
    for (const s of series) {
      if (s.winner !== null) continue;
      const date = s.round === "finale" ? (s.match_date ?? e.final_date) : s.match_date;
      const time = s.round === "finale" ? (s.match_time ?? e.final_time) : s.match_time;
      if (!overdue(date, time, now)) continue;
      todos.push({
        id: `match-${s.id}`,
        kind: "urgent",
        icon: s.round === "finale" ? "trophy" : "ball",
        title: `${versus(s)} : pas de résultat`,
        sub: `${ROUND[s.round]} ${e.label} · prévu le ${dayFmt.format(new Date(`${date}T00:00:00Z`))}`,
        href: `${href}#${s.round === "finale" ? "finale" : s.round === "demi" ? "demi-finales" : "poule"}`,
        cta: "Saisir",
      });
    }
    const next = nextPhase(league, e);
    if (next) todos.push({ id: `phase-${e.start_year}`, kind: "urgent", icon: "trophy", href, cta: "Ouvrir", ...next });
  }

  // All-EBL de la saison en cours.
  const vote = allebl.find((s) => s.start_year === year);
  const phase = votePhase(vote);
  const voteHref = `/admin/editions/${year}/all-ebl`;
  if (phase === "ouvert") {
    todos.push({
      id: "allebl-open",
      kind: "urgent",
      icon: "vote",
      title: "Vote All-EBL ouvert",
      sub: vote?.allebl_closes_at ? `Ferme ${formatWhen(vote.allebl_closes_at)}` : "Pas de date de fermeture",
      href: voteHref,
      cta: "Suivre",
    });
  } else if (phase === "clos" && !vote?.allebl_published) {
    todos.push({
      id: "allebl-publish",
      kind: "urgent",
      icon: "vote",
      title: "Vote All-EBL clos : résultats à publier",
      sub: "Le public ne voit l'équipe qu'après publication",
      href: voteHref,
      cta: "Publier",
    });
  }

  // Promos en études : identité et effectif.
  const studying = studyingPromos(league, year);
  for (const p of studying) {
    const players = data.players.filter((pl) => pl.promo === p.number);
    const missing = [
      !p.name && "nom",
      !p.logo_url && "logo",
      players.length === 0 ? "joueurs" : !players.some((pl) => pl.is_captain) && "capitaine",
    ].filter(Boolean) as string[];
    if (missing.length === 0) continue;
    todos.push({
      id: `promo-${p.number}`,
      kind: "donnees",
      icon: "users",
      title: `${promoCode(p)}${p.name ? ` · ${p.name}` : ""} : ${listFr(missing.map((m) => `pas de ${m}`))}`,
      sub: !p.logo_url ? "La carte de la promo affiche l'écusson généré" : "Fiche de la promo à compléter",
      href: `/admin/promos/${p.number}`,
      cta: "Compléter",
    });
  }

  const noPhoto = studying
    .map((p) => ({ p, n: data.players.filter((pl) => pl.promo === p.number && !pl.photo_url).length }))
    .filter((x) => x.n > 0);
  const total = noPhoto.reduce((sum, x) => sum + x.n, 0);
  if (total > 0) {
    const worst = [...noPhoto].sort((a, b) => b.n - a.n)[0].p;
    todos.push({
      id: "photos",
      kind: "donnees",
      icon: "camera",
      title: `${total} joueur${total > 1 ? "s" : ""} sans photo`,
      sub: noPhoto.map((x) => `${promoCode(x.p)} : ${x.n}`).join(" · "),
      href: `/admin/promos/${worst.number}`,
      cta: "Voir",
    });
  }

  if (hallCandidates) {
    todos.push({
      id: "hof",
      kind: "donnees",
      icon: "star",
      title: `Hall of Fame : ${hallCandidates} candidat${hallCandidates > 1 ? "s" : ""}`,
      sub: "À décider avant la prochaine finale",
      href: "/admin/hall-of-fame",
      cta: "Examiner",
    });
  }

  return todos;
}

/** Poule finie sans demies, ou demies finies sans finale : la phase suivante est à lancer. */
function nextPhase(league: League, e: EditionView): Pick<Todo, "title" | "sub"> | null {
  const n = e.teams.length;
  const pouleDone = e.poule.length > 0 && e.poule.length >= (n * (n - 1)) / 2 && e.poule.every((s) => s.winner !== null);
  if (pouleDone && e.semis.length === 0 && e.semiLosers.length === 0) {
    const semis = league.proposedSemis(e);
    return {
      title: "Poule terminée : place aux demi-finales",
      sub: semis.length ? semis.map(([a, b]) => `${promoCode(a)} contre ${promoCode(b)}`).join(" · ") : `Poule ${e.label}`,
    };
  }
  if (e.semis.length >= 2 && e.semis.every((s) => s.winner !== null) && !e.final) {
    const [a, b] = e.semis.map((s) => s.winner!);
    return { title: "Demi-finales jouées : place à la finale", sub: `${promoCode(league.promo(a)!)} contre ${promoCode(league.promo(b)!)}` };
  }
  return null;
}

/** « a, b et c » */
function listFr(items: string[]) {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} et ${items.at(-1)}`;
}
