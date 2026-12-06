import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getLeagueData } from "@/lib/data";
import { buildLeague, darkenHex, promoCode, promoName, promoSlug, readableAccent } from "@/lib/league";
import { CRITERION_LABEL, getHallOfFame, type HallEntry } from "@/lib/hall-of-fame";
import type { Player, Promo } from "@/lib/types";
import { PromoBadge } from "@/components/promo-badge";
import { LineIcon } from "@/components/icons";
import { PageTitle, Section } from "@/components/ui";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Hall of Fame",
  description: "Les légendes de l'ESATIC Basket League : joueurs et promos entrés au Hall of Fame.",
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

export default async function HallOfFamePage() {
  const league = buildLeague(await getLeagueData());
  const { entries } = await getHallOfFame();
  const legends = group<Player>(entries, (e) => e.player_id, (id) => league.player(id));
  const promos = group<Promo>(entries, (e) => e.promo, (n) => league.promo(n));

  return (
    <>
      <PageTitle
        kicker="Ceux qui ont marqué l'EBL"
        title="Hall of Fame"
        intro="Chaque année, le jour de la finale, les admins font entrer 2 ou 3 noms au Hall of Fame. Seules les promos qui ont fini leurs études peuvent y entrer."
      />

      {entries.length === 0 && (
        <p className="mx-auto max-w-6xl px-4 pt-10 text-ink-soft">
          Aucune entrée pour l&apos;instant. Les premières intronisations seront annoncées le jour d&apos;une finale.
        </p>
      )}

      {legends.length > 0 && (
        <Section kicker="Joueurs" title="Légendes">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {legends.map(({ target: pl, entries: es }) => {
              const promo = league.promo(pl.promo)!;
              return (
                <li key={pl.id} data-reveal>
                  <figure
                    className="flex h-full flex-col overflow-hidden rounded-2xl border-2 bg-night p-2 text-white shadow-lg"
                    style={{ borderColor: readableAccent(promo.color_secondary) }}
                  >
                    <div className="relative overflow-hidden rounded-xl">
                      {pl.photo_url ? (
                        <Image
                          src={pl.photo_url}
                          alt={pl.full_name}
                          width={480}
                          height={600}
                          sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                          className="aspect-[4/5] w-full object-cover object-top"
                        />
                      ) : (
                        <div
                          className="flex aspect-[4/5] items-center justify-center font-display text-7xl font-bold text-white/80"
                          style={{ background: promo.color_primary }}
                          aria-hidden
                        >
                          {pl.full_name
                            .split(/\s+/)
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join("")}
                        </div>
                      )}
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-night shadow">
                        <LineIcon name="trophy" size={14} /> Hall of Fame {es[0].induction_year}
                      </span>
                    </div>
                    <figcaption
                      className="relative mt-2 flex flex-1 flex-col gap-2 overflow-hidden rounded-lg px-4 py-3"
                      style={{ background: promo.color_primary }}
                    >
                      {promo.logo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={promo.logo_url}
                          alt=""
                          aria-hidden
                          className="absolute -right-4 -top-4 h-20 w-20 rounded-full object-cover opacity-[0.16] grayscale"
                        />
                      )}
                      <p className="ebl-name font-display text-2xl font-bold uppercase leading-tight">{pl.full_name}</p>
                      <Link
                        href={`/promos/${promoSlug(promo)}`}
                        className="text-xs font-semibold uppercase tracking-wider hover:underline"
                        style={{ color: readableAccent(promo.color_secondary) }}
                      >
                        {promoName(promo)} · {promoCode(promo)}
                      </Link>
                      <Criteria entries={es} />
                      <Citations entries={es} />
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {promos.length > 0 && (
        <Section kicker="Promos" title="Promos de légende">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {promos.map(({ target: promo, entries: es }) => (
              <li key={promo.number} data-reveal>
                <Link
                  href={`/promos/${promoSlug(promo)}`}
                  className="group relative isolate flex h-full min-h-[236px] flex-col gap-3 overflow-hidden rounded-[18px] p-[22px] text-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl focus-visible:-translate-y-1"
                  style={{ background: `linear-gradient(140deg, ${promo.color_primary}, ${darkenHex(promo.color_primary)})` }}
                >
                  <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_30%,rgb(0_0_0/0.45))]" />
                  {promo.logo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={promo.logo_url}
                      alt=""
                      aria-hidden
                      className="absolute -right-[30px] -top-[30px] -z-10 h-[170px] w-[170px] rounded-full object-cover opacity-[0.16] grayscale"
                    />
                  )}
                  <span aria-hidden className="ebl-shine" />
                  <div className="flex items-start justify-between gap-3">
                    <PromoBadge
                      promo={promo}
                      size={72}
                      className="!rounded-full border-[3px] border-white/85 transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110"
                    />
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-night">
                      <LineIcon name="trophy" size={14} /> {es[0].induction_year}
                    </span>
                  </div>
                  <p className="font-display text-[13px] font-bold tracking-[0.08em]">{promoCode(promo)}</p>
                  <p className="ebl-name font-display text-[26px] font-bold uppercase leading-tight">{promoName(promo)}</p>
                  <div className="mt-auto space-y-2">
                    <Criteria entries={es} />
                    <Citations entries={es} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Criteria({ entries }: { entries: HallEntry[] }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {entries.map((e) => (
        <span key={e.id} className="rounded-full bg-black/30 px-2.5 py-0.5 text-xs font-semibold">
          {CRITERION_LABEL[e.criterion]}
        </span>
      ))}
    </p>
  );
}

function Citations({ entries }: { entries: HallEntry[] }) {
  const quotes = entries.filter((e) => e.citation);
  if (!quotes.length) return null;
  return (
    <>
      {quotes.map((e) => (
        <blockquote key={e.id} className="text-sm italic text-white/85">
          « {e.citation} »
        </blockquote>
      ))}
    </>
  );
}
