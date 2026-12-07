import Link from "next/link";
import { getLeagueData } from "@/lib/data";
import { buildLeague, promoName } from "@/lib/league";
import { getHomeSettings } from "@/lib/home-settings";
import { HomeSettingsForm } from "../../home-settings-form";

/** Ce que les visiteurs voient sous la navigation : sorti du tableau de bord, on n'y touche que quelques fois par saison. */
export default async function AdminHomeSettings() {
  const league = buildLeague(await getLeagueData());
  const pending = league.editions.find((e) => e.final && e.final.winner === null);
  const champion = league.editions.find((edition) => edition.champion);
  const { settings, ready, imagesReady } = await getHomeSettings();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase">Page d&apos;accueil du site</h1>
          <p className="mt-1 text-sm text-ink-soft">Ce que les visiteurs voient sous la navigation.</p>
        </div>
        <Link href="/" target="_blank" className="text-sm font-semibold text-teal hover:underline">
          Voir l&apos;accueil ↗
        </Link>
      </div>
      {ready ? (
        <HomeSettingsForm
          key={JSON.stringify(settings)}
          settings={settings}
          imagesReady={imagesReady}
          finalLabel={pending?.label ?? null}
          championLabel={champion?.champion ? `Champion ${champion.label} : ${promoName(champion.champion)}` : null}
        />
      ) : (
        <p className="text-sm text-ink-soft">
          Réglages indisponibles. Applique la migration <code>0010_homepage_settings.sql</code> dans Supabase. Le mode
          automatique reste actif.
        </p>
      )}
    </div>
  );
}
