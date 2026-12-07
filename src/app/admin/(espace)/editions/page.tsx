import Link from "next/link";
import { getLeagueData } from "@/lib/data";
import { buildLeague, currentSeasonYear, promoName, type EditionView } from "@/lib/league";
import { PromoBadge } from "@/components/promo-badge";
import { saveEdition } from "../../actions";
import { ActionForm, inputCls, labelCls } from "../../form";
import { AdminIcon } from "../../admin-icons";

const STATUS = {
  a_completer: { label: "À compléter", cls: "bg-gold/20 text-ink" },
  en_cours: { label: "En cours", cls: "bg-teal-soft text-teal-strong" },
  terminee: { label: "Terminée", cls: "bg-surface-2 text-ink-soft" },
  annulee: { label: "Annulée", cls: "bg-red-100 text-red-700" },
} as const;

/** Avancement d'une édition : poule, demi-finales, finale, distinctions. */
function steps(e: EditionView) {
  if (e.cancelled) return [false, false, false, false];
  const n = e.teams.length;
  const poule = e.poule.length > 0 && e.poule.length >= (n * (n - 1)) / 2 && e.poule.every((s) => s.winner !== null);
  const semis = (e.semis.length >= 2 && e.semis.every((s) => s.winner !== null)) || e.semiLosers.length >= 2;
  return [poule, semis, !!e.champion, e.awards.length > 0];
}
const STEP_LABEL = ["poule", "demi-finales", "finale", "distinctions"];

export default async function AdminEditions() {
  const league = buildLeague(await getLeagueData());
  const nextYear = Math.max(currentSeasonYear(), ...league.editions.map((e) => e.start_year + 1));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase">Éditions</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Une ligne par saison. Les 4 traits montrent l&apos;avancement : poule, demi-finales, finale, distinctions.
        </p>
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {league.editions.map((e) => {
          const done = steps(e);
          const s = STATUS[e.status];
          const played = e.poule.filter((x) => x.winner !== null).length;
          return (
            <li key={e.start_year}>
              <Link
                href={`/admin/editions/${e.start_year}`}
                className="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-2"
              >
                <span className="w-20 shrink-0 font-display text-lg font-bold">{e.label}</span>
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                  {e.champion ? (
                    <>
                      <AdminIcon name="trophy" size={16} className="text-gold" />
                      <PromoBadge promo={e.champion} size={22} className="!rounded-md" />
                      <b className="truncate">{promoName(e.champion)}</b>
                    </>
                  ) : (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
                  )}
                  {e.status === "en_cours" && e.poule.length > 0 && !e.champion && (
                    <span className="text-ink-soft">
                      · poule {played}/{e.poule.length}
                    </span>
                  )}
                </span>
                <span
                  className="hidden w-28 shrink-0 gap-1 sm:flex"
                  title={`Avancement : ${STEP_LABEL.map((l, i) => `${l} ${done[i] ? "✓" : "—"}`).join(", ")}`}
                >
                  {done.map((ok, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${ok ? "bg-teal" : "bg-surface-2"}`} />
                  ))}
                </span>
                <AdminIcon name="chevron" size={18} className="text-ink-soft" />
              </Link>
            </li>
          );
        })}
      </ul>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Nouvelle édition</h2>
        <ActionForm action={saveEdition} submit="Créer">
          <input type="hidden" name="mode" value="create" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              <span>
                Année de début (ex : {nextYear} pour {nextYear}-{String(nextYear + 1).slice(2)})
              </span>
              <input name="start_year" type="number" defaultValue={nextYear} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Statut</span>
              <select name="status" defaultValue="en_cours" className={inputCls}>
                <option value="en_cours">En cours</option>
                <option value="terminee">Terminée</option>
                <option value="a_completer">À compléter</option>
                <option value="annulee">Annulée</option>
              </select>
            </label>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
