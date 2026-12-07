import type { Metadata } from "next";
import { getLeagueData } from "@/lib/data";
import { buildLeague, promoCode, promoName, promoSlug } from "@/lib/league";
import { CRITERION_LABEL, getHallOfFame, type HallEntry } from "@/lib/hall-of-fame";
import type { Player, Promo } from "@/lib/types";
import { HallOfFameView, type LegendCard, type PromoPodium } from "@/components/hall-of-fame-view";

export const revalidate = 60;

// Page accessible par son adresse seulement : pas de lien dans le menu, pas d'indexation.
export const metadata: Metadata = {
  title: "Hall of Fame",
  description: "Les légendes de l'ESATIC Basket League : joueurs et promos entrés au Hall of Fame.",
  robots: { index: false, follow: false },
};

/** Plusieurs critères pour un même joueur ou une même promo : une seule carte. */
function group<T>(entries: HallEntry[], keyOf: (e: HallEntry) => number | null, resolve: (k: number) => T | null) {
  const map = new Map<number, { target: T; entries: HallEntry[] }>();
  for (const e of entries) {
    const k = keyOf(e);
    if (k === null) continue;
    const target = resolve(k);
    if (!target) continue;
    const g = map.get(k) ?? { target, entries: [] };
    g.entries.push(e);
    map.set(k, g);
  }
  return [...map.values()].sort(
    (a, b) => Math.min(...a.entries.map((e) => e.induction_year)) - Math.min(...b.entries.map((e) => e.induction_year)),
  );
}

const citations = (es: HallEntry[]) => es.flatMap((e) => (e.citation ? [e.citation] : []));

export default async function HallOfFamePage() {
  const league = buildLeague(await getLeagueData());
  const { entries } = await getHallOfFame();

  const legends: LegendCard[] = group<Player>(entries, (e) => e.player_id, (id) => league.player(id)).flatMap(
    ({ target: pl, entries: es }) => {
      const promo = league.promo(pl.promo);
      if (!promo) return [];
      return [
        {
          id: pl.id,
          name: pl.full_name,
          photo: pl.photo_url,
          color: promo.color_primary,
          promoLabel: `${promoCode(promo)} ${promoName(promo)}`,
          promoHref: `/promos/${promoSlug(promo)}`,
          year: es[0].induction_year,
          criteria: es.map((e) => CRITERION_LABEL[e.criterion]),
          citations: citations(es),
        },
      ];
    },
  );

  const promos: PromoPodium[] = group<Promo>(entries, (e) => e.promo, (n) => league.promo(n)).map(
    ({ target: p, entries: es }) => ({
      number: p.number,
      name: promoName(p),
      code: promoCode(p),
      logo: p.logo_url,
      color: p.color_primary,
      href: `/promos/${promoSlug(p)}`,
      year: es[0].induction_year,
      titles: league.editions.filter((e) => e.champion?.number === p.number).length,
      criteria: es.map((e) => CRITERION_LABEL[e.criterion]),
      citations: citations(es),
    }),
  );

  return <HallOfFameView legends={legends} promos={promos} />;
}
