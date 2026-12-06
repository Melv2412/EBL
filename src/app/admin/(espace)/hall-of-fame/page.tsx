import Link from "next/link";
import { getLeagueData } from "@/lib/data";
import { buildLeague, currentSeasonYear, promoCode, promoName } from "@/lib/league";
import {
  CRITERION_LABEL,
  PLAYER_CRITERIA,
  PROMO_CRITERIA,
  getHallOfFame,
  hallCandidates,
  hasFinished,
} from "@/lib/hall-of-fame";
import { deleteHallEntry, induct } from "../../actions";
import { ActionForm, DeleteButton, inputCls, labelCls } from "../../form";

export default async function AdminHallOfFame() {
  const data = await getLeagueData();
  const league = buildLeague(data);
  const { entries, ready } = await getHallOfFame();
  const year = currentSeasonYear();
  // L'intronisation est annoncée le jour de la finale, qui tombe l'année civile suivant le début de saison.
  const defaultYear = year + 1;

  if (!ready) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl font-bold uppercase">Hall of Fame</h1>
        <p className="text-sm text-ink-soft">
          Indisponible. Applique la migration <code>0016_hall_of_fame.sql</code> dans Supabase.
        </p>
      </div>
    );
  }

  const candidates = hallCandidates(league, entries, year);
  const finished = league.promos.filter((p) => hasFinished(league, p, year));
  const eligiblePlayers = data.players
    .filter((pl) => finished.some((p) => p.number === pl.promo))
    .sort((a, b) => b.promo - a.promo || a.full_name.localeCompare(b.full_name));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold uppercase">Hall of Fame</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Seules les promos qui ont fini leur M2 peuvent entrer. 2 à 3 entrées par an, annoncées le jour de la finale.{" "}
          <Link href="/hall-of-fame" target="_blank" className="text-teal">
            Voir la page ↗
          </Link>
        </p>
      </div>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Candidats éligibles</h2>
        {candidates.length === 0 ? (
          <p className="text-sm text-ink-soft">Aucun candidat calculé pour l&apos;instant.</p>
        ) : (
          <ul className="space-y-3">
            {candidates.map((c) => (
              <li
                key={`${c.criterion}-${c.player?.id ?? c.promo.number}`}
                className="rounded-2xl border border-line bg-surface p-4"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-teal">{CRITERION_LABEL[c.criterion]}</p>
                <p className="font-display text-lg font-bold uppercase">
                  {c.player ? c.player.full_name : promoName(c.promo)}{" "}
                  <span className="text-sm font-medium text-ink-soft">({promoCode(c.promo)})</span>
                </p>
                <p className="mb-3 text-sm text-ink-soft">{c.reasons.join(" · ")}</p>
                <ActionForm action={induct} submit="Introniser">
                  <input type="hidden" name="criterion" value={c.criterion} />
                  {c.player ? (
                    <input type="hidden" name="player_id" value={c.player.id} />
                  ) : (
                    <input type="hidden" name="promo" value={c.promo.number} />
                  )}
                  <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
                    <label className={labelCls}>
                      <span>Année</span>
                      <input name="induction_year" type="number" defaultValue={defaultYear} required className={inputCls} />
                    </label>
                    <label className={labelCls}>
                      <span>Phrase d&apos;hommage (facultative)</span>
                      <input name="citation" maxLength={280} className={inputCls} />
                    </label>
                  </div>
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-1 font-display text-xl font-bold uppercase">Intronisation manuelle</h2>
        <p className="mb-4 text-sm text-ink-soft">
          Pour un cas que le site ne calcule pas (All-EBL, capitaine d&apos;une autre saison). Critère joueur : choisis le
          joueur. Critère promo : choisis la promo.
        </p>
        <ActionForm action={induct} submit="Introniser">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              <span>Critère</span>
              <select name="criterion" required className={inputCls}>
                <optgroup label="Légendes (joueurs)">
                  {Object.entries(PLAYER_CRITERIA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Promos de légende">
                  {Object.entries(PROMO_CRITERIA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className={labelCls}>
              <span>Année d&apos;intronisation</span>
              <input name="induction_year" type="number" defaultValue={defaultYear} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Joueur</span>
              <select name="player_id" defaultValue="" className={inputCls}>
                <option value="">—</option>
                {eligiblePlayers.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    IT{pl.promo} · {pl.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelCls}>
              <span>Promo</span>
              <select name="promo" defaultValue="" className={inputCls}>
                <option value="">—</option>
                {finished.map((p) => (
                  <option key={p.number} value={p.number}>
                    {promoCode(p)} · {promoName(p)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={labelCls}>
            <span>Phrase d&apos;hommage (facultative)</span>
            <input name="citation" maxLength={280} className={inputCls} />
          </label>
        </ActionForm>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Intronisés ({entries.length})</h2>
        {entries.length === 0 ? (
          <p className="text-sm text-ink-soft">Personne pour l&apos;instant. La page publique reste cachée du menu.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {[...entries].reverse().map((e) => {
              const player = e.player_id ? league.player(e.player_id) : null;
              const promo = league.promo(player?.promo ?? e.promo ?? 0);
              const name = player?.full_name ?? (promo ? promoName(promo) : "?");
              return (
                <li key={e.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {name} {promo && <span className="text-sm font-normal text-ink-soft">({promoCode(promo)})</span>}
                    </p>
                    <p className="text-sm text-ink-soft">
                      {CRITERION_LABEL[e.criterion]} · {e.induction_year}
                      {e.citation ? ` · « ${e.citation} »` : ""}
                    </p>
                  </div>
                  <DeleteButton
                    action={deleteHallEntry}
                    fields={{ id: e.id }}
                    label="Retirer"
                    confirmText={`Retirer ${name} du Hall of Fame ?`}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
