import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { currentSeasonYear, levelOf, type League } from "./league";
import type { Player, Promo } from "./types";

/**
 * Hall of Fame : joueurs (« Légendes ») et promos (« Promos de légende ») intronisés par les admins.
 * Le site calcule les candidats éligibles, les admins décident. Migration 0016.
 */

export const PLAYER_CRITERIA = {
  mvp: "MVP",
  all_ebl: "2 fois dans l'All-EBL",
  champion_capitaine: "Champion et capitaine",
} as const;

export const PROMO_CRITERIA = {
  double: "Doublé",
  premier_titre_l1: "Titre en L1",
  saison_parfaite: "Saison parfaite",
} as const;

export type PlayerCriterion = keyof typeof PLAYER_CRITERIA;
export type PromoCriterion = keyof typeof PROMO_CRITERIA;
export type Criterion = PlayerCriterion | PromoCriterion;

export const CRITERION_LABEL: Record<Criterion, string> = { ...PLAYER_CRITERIA, ...PROMO_CRITERIA };

export function isPlayerCriterion(c: string): c is PlayerCriterion {
  return c in PLAYER_CRITERIA;
}
export function isPromoCriterion(c: string): c is PromoCriterion {
  return c in PROMO_CRITERIA;
}

export type HallEntry = {
  id: number;
  induction_year: number;
  player_id: number | null;
  promo: number | null;
  criterion: Criterion;
  citation: string | null;
};

/** Entrées du Hall of Fame ; `ready` est faux tant que la migration 0016 n'est pas passée. */
export const getHallOfFame = cache(async (): Promise<{ entries: HallEntry[]; ready: boolean }> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { entries: [], ready: false };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.from("hall_of_fame").select("*").order("induction_year").order("id");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { entries: [], ready: false };
    throw new Error(`Hall of Fame : ${error.message}`);
  }
  return { entries: data ?? [], ready: true };
});

/**
 * Une promo peut entrer au Hall of Fame une fois ses études finies : après son M2,
 * ou en M2 dès que la finale de la saison est jouée (l'intronisation est annoncée ce jour-là).
 * Une promo d'anciens qui revient jouer ne change rien : elle est déjà éligible.
 */
export function hasFinished(league: League, promo: Promo, year = currentSeasonYear()) {
  const level = levelOf(promo, year);
  if (level === "Anciens") return true;
  return level === "M2" && !!league.edition(year)?.champion;
}

export type Candidate = {
  criterion: Criterion;
  promo: Promo;
  player: Player | null;
  /** Ce qui justifie la candidature, ex : « MVP 2023-24 ». */
  reasons: string[];
};

/**
 * Candidats éligibles calculés à partir des données : MVP, champion et capitaine, doublé,
 * titre en L1, saison parfaite. Les promos qui n'ont pas fini leurs études et les entrées déjà
 * intronisées sont exclues. L'All-EBL (à partir de 2027) se saisit à la main.
 */
export function hallCandidates(league: League, entries: HallEntry[], year = currentSeasonYear()): Candidate[] {
  const out = new Map<string, Candidate>();
  const done = new Set(entries.map((e) => `${e.criterion}:${e.player_id ?? `p${e.promo}`}`));
  const add = (criterion: Criterion, promo: Promo, player: Player | null, reason: string) => {
    if (!hasFinished(league, promo, year)) return;
    const key = `${criterion}:${player ? player.id : `p${promo.number}`}`;
    if (done.has(key)) return;
    const c = out.get(key) ?? { criterion, promo, player, reasons: [] };
    if (!c.reasons.includes(reason)) c.reasons.push(reason);
    out.set(key, c);
  };

  const chrono = [...league.editions].sort((a, b) => a.start_year - b.start_year);
  for (const e of chrono) {
    for (const a of e.awards) {
      if (a.type === "mvp") add("mvp", a.promo, a.player, `MVP ${e.label}`);
      if (a.type === "mvp_finale") add("mvp", a.promo, a.player, `MVP de la finale ${e.label}`);
    }

    const champ = e.champion;
    if (!champ) continue;

    // Les capitaines ne sont pas historisés : on propose le capitaine actuel, à vérifier.
    for (const pl of league.playersOf(champ).filter((p) => p.is_captain)) {
      add("champion_capitaine", champ, pl, `Capitaine de ${champ.name ?? `IT${champ.number}`}, championne ${e.label} (à vérifier)`);
    }

    if (levelOf(champ, e.start_year) === "L1") add("premier_titre_l1", champ, null, `Championne en L1 (${e.label})`);

    // Doublé : titre à la saison suivante. Une saison annulée entre les deux ne coupe pas la série.
    let y = e.start_year + 1;
    while (league.edition(y)?.cancelled) y++;
    const next = league.edition(y);
    if (next?.champion?.number === champ.number) add("double", champ, null, `Championne ${e.label} et ${next.label}`);

    // Saison parfaite : titre sans aucune défaite. Il faut connaître au moins un match de poule de la promo.
    const played = [...e.poule, ...e.semis, ...(e.final ? [e.final] : [])].filter(
      (s) => s.winner !== null && (s.promo_a === champ.number || s.promo_b === champ.number),
    );
    const pouleKnown = e.poule.some((s) => s.winner !== null && (s.promo_a === champ.number || s.promo_b === champ.number));
    if (pouleKnown && played.every((s) => s.winner === champ.number)) {
      add("saison_parfaite", champ, null, `Titre ${e.label} sans perdre un match`);
    }
  }
  return [...out.values()];
}
