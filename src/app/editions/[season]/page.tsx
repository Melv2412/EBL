import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeagueData } from "@/lib/data";
import { buildLeague, parseSeason, promoCode, promoName, promoSlug, seasonLabel } from "@/lib/league";
import { PromoBadge } from "@/components/promo-badge";
import { PageTitle, Section } from "@/components/ui";
import { PouleTable, ProposedSemis, ResultCards, SeriesCard, UpcomingList } from "@/components/season";
import { AllEblCourt } from "@/components/all-ebl-court";
import { AwardsGrid } from "@/components/awards-board";
import { EditionTabs } from "@/components/edition-tabs";
import { getAllEbl, publishedTeam, votePhase } from "@/lib/allebl";

export const revalidate = 60;

const afterFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

type Props = { params: Promise<{ season: string }> };

export async function generateStaticParams() {
  const data = await getLeagueData();
  return data.editions.map((e) => ({ season: seasonLabel(e.start_year) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { season } = await params;
  const year = parseSeason(season);
  if (year === null) return {};
  const e = buildLeague(await getLeagueData()).edition(year);
  if (!e) return {};
  const description = e.champion
    ? `${promoName(e.champion)} (${promoCode(e.champion)}) champion de l'EBL ${e.label}.`
    : `L'édition ${e.label} de l'ESATIC Basket League.`;
  return { title: `Édition ${e.label}`, description, openGraph: { title: `EBL ${e.label}`, description } };
}

export default async function EditionPage({ params }: Props) {
  const { season } = await params;
  const year = parseSeason(season);
  const data = await getLeagueData();
  const league = buildLeague(data);
  const e = year === null ? null : league.edition(year);
  if (!e) notFound();
  const [allEbl, { settings }] = await Promise.all([publishedTeam(e.start_year, data), getAllEbl()]);
  const vote = settings.find((x) => x.start_year === e.start_year);
  const voteOpen = !allEbl && !!vote?.allebl_published && votePhase(vote) === "ouvert";

  const finalPhase =
    e.final || e.semis.length > 0 || e.semiLosers.length > 0 || (e.poule.length > 0 && !e.final) ? (
      <>
        {e.semis.length === 0 && e.poule.length > 0 && !e.final && (
          <Section title="Demi-finales" kicker="Au meilleur des 3">
            <ProposedSemis edition={e} league={league} />
          </Section>
        )}

        {e.final && (
          <Section title="La finale" kicker={e.final.winner ? undefined : "À venir"}>
            <SeriesCard series={e.final} league={league} year={e.start_year} big />
          </Section>
        )}

        {e.semis.length > 0 && (
          <Section title="Demi-finales" kicker="Au meilleur des 3">
            <div className="grid gap-4 sm:grid-cols-2">
              {e.semis.map((s) => (
                <SeriesCard key={s.id} series={s} league={league} year={e.start_year} />
              ))}
            </div>
          </Section>
        )}

        {e.semis.length === 0 && e.semiLosers.length > 0 && (
          <Section title="Demi-finalistes" kicker="Éliminés en demi-finale">
            <ul className="flex flex-wrap gap-3">
              {e.semiLosers.map((p) => (
                <li key={p.number}>
                  <Link
                    href={`/promos/${promoSlug(p)}`}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 pr-5 hover:border-teal"
                  >
                    <PromoBadge promo={p} size={44} />
                    <span>
                      <span className="block font-display text-lg font-bold uppercase leading-tight">{promoName(p)}</span>
                      <span className="text-xs text-ink-soft">{promoCode(p)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </>
    ) : null;

  const poule =
    e.poule.length > 0 ? (
      <>
        <section className="mx-auto max-w-6xl px-4 pt-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <h2 className="font-display text-3xl font-bold uppercase sm:text-4xl">La poule</h2>
            <p className="text-sm text-ink-soft">Les quatre premiers vont en demi-finale</p>
          </div>
          <PouleTable edition={e} league={league} />
        </section>
        {league.upcoming(e).length > 0 && (
          <Section title="Prochains matchs">
            <UpcomingList edition={e} league={league} />
          </Section>
        )}
        <Section title="Résultats">
          <ResultCards edition={e} league={league} />
        </Section>
      </>
    ) : null;

  const finalDay = e.final?.match_date ? afterFmt.format(new Date(`${e.final.match_date}T00:00:00Z`)) : null;
  const pendingWhen = e.status === "en_cours" ? (finalDay ? `Après le ${finalDay}` : "Après la finale") : undefined;
  const awards =
    e.awards.length > 0 || pendingWhen ? <AwardsGrid awards={e.awards} year={e.start_year} pendingWhen={pendingWhen} /> : null;

  const allStar = allEbl ? (
    <Section
      title="All-Star EBL Team"
      kicker="L'équipe type de la saison"
      action={{ href: `/all-star?saison=${e.label}`, label: "Détail du vote" }}
    >
      <AllEblCourt team={allEbl} players={data.players} promos={data.promos} />
    </Section>
  ) : voteOpen ? (
    <Section title="All-Star EBL Team">
      <div className="rounded-2xl border-2 border-dashed border-teal/60 bg-surface px-6 py-10 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal">Le vote est ouvert</p>
        <p className="mx-auto mt-3 max-w-md font-display text-2xl font-bold uppercase leading-tight">
          Le cinq majeur {e.label} sera dévoilé après la finale.
        </p>
        <Link
          href="/vote"
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-teal px-6 font-semibold text-white transition hover:-translate-y-0.5 hover:bg-teal-strong"
        >
          Voter maintenant →
        </Link>
      </div>
    </Section>
  ) : null;

  const tabs = [
    finalPhase && { id: "phase-finale", label: "Phase finale", panel: finalPhase },
    poule && { id: "poule", label: "La poule", panel: poule },
    awards && { id: "distinctions", label: "Distinctions", panel: <Section title="Distinctions">{awards}</Section> },
    allStar && { id: "all-star", label: "All-Star", panel: allStar },
  ].filter((t) => !!t);

  return (
    <>
      <PageTitle
        kicker={e.cancelled ? "Édition annulée" : e.status === "en_cours" ? "Édition en cours" : "Édition"}
        title={`EBL ${e.label}`}
        intro={e.summary ?? undefined}
      >
        {allEbl && (
          <Link
            href={`/all-star?saison=${e.label}`}
            className="mt-6 inline-block rounded-full bg-gold px-5 py-2 text-sm font-semibold text-night transition hover:-translate-y-0.5"
          >
            ⭐ All-Star EBL Team {e.label} →
          </Link>
        )}
      </PageTitle>

      {e.cancelled && (
        <Section title="Saison annulée">
          <p className="rounded-2xl border border-red-600/40 bg-red-600/5 p-4 text-ink">
            Cette édition a été annulée : aucun champion, aucune finale.
            {e.summary ? "" : " Les matchs déjà joués restent affichés ci-dessous."}
          </p>
        </Section>
      )}

      {!e.known && (
        <Section title="À raconter">
          <p className="text-ink-soft">
            On ne connaît pas encore le palmarès de cette édition. Si tu y étais, écris-nous sur WhatsApp (lien en bas
            de page).
          </p>
        </Section>
      )}

      {/* Saison annulée ou inconnue : tout à la suite, sans onglets. */}
      {(e.cancelled || !e.known) && (
        <>
          {poule}
          {finalPhase}
          {awards && <Section title="Distinctions">{awards}</Section>}
          {allStar}
        </>
      )}

      {!e.cancelled && e.known && tabs.length > 0 && <EditionTabs tabs={tabs} />}

      <div className="mx-auto max-w-6xl px-4 pt-10">
        <Link href="/editions" className="text-sm font-medium text-teal">
          ← Toutes les éditions
        </Link>
      </div>
    </>
  );
}
