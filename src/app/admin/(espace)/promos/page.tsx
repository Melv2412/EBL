import { getLeagueData } from "@/lib/data";
import { buildLeague, currentSeasonYear, levelOf, promoCode } from "@/lib/league";
import { PromoBadge } from "@/components/promo-badge";
import { savePromo } from "../../actions";
import { ActionForm, inputCls, labelCls } from "../../form";
import { AdminIcon } from "../../admin-icons";
import { PromoBrowser, type PromoItem } from "./promo-browser";

export default async function AdminPromos() {
  const data = await getLeagueData();
  const league = buildLeague(data);
  const next = Math.max(...data.promos.map((p) => p.number)) + 1;
  const lastEntry = Math.max(...data.promos.map((p) => p.entry_year)) + 1;
  const year = currentSeasonYear();
  const season = `${year}-${String(year + 1).slice(2)}`;

  const items: PromoItem[] = [...league.promos]
    .sort((a, b) => b.number - a.number)
    .map((p) => {
      const roster = data.players.filter((pl) => pl.promo === p.number);
      const level = levelOf(p, year);
      const captain = roster.find((pl) => pl.is_captain)?.full_name ?? null;
      const alumni = level === "Anciens";
      const missing = [
        ...(p.name ? [] : ["nom"]),
        ...(p.logo_url ? [] : ["logo"]),
        // Le capitaine n'est demandé qu'aux promos qui jouent encore.
        ...(captain || alumni ? [] : ["capitaine"]),
      ];
      return {
        number: p.number,
        title: `${promoCode(p)} · ${p.name ?? "Sans nom"}`,
        color: p.color_primary,
        level: level === "Anciens" ? null : level,
        badge: <PromoBadge promo={p} size={alumni ? 40 : 52} />,
        players: roster.length,
        captain,
        noPhoto: roster.filter((pl) => !pl.photo_url).length,
        missing: missing.length ? [`${missing.join(", ")} manquant${missing.length > 1 ? "s" : ""}`] : [],
        search: [promoCode(p), p.name ?? "", ...roster.map((pl) => pl.full_name)].join(" "),
        alumni,
      };
    });
  const current = items.filter((p) => !p.alumni).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase">Promos et joueurs</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {current} promo{current > 1 ? "s" : ""} en études, {items.length - current} promos d&apos;anciens ·{" "}
            {data.players.length} joueurs
          </p>
        </div>
        <a
          href="#nouvelle-promo"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold hover:border-teal"
        >
          <AdminIcon name="plus" size={18} />
          Nouvelle promo
        </a>
      </div>

      <PromoBrowser items={items} season={season} />

      <section id="nouvelle-promo" className="scroll-mt-24 rounded-2xl border border-line bg-surface p-5">
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Nouvelle promo</h2>
        <ActionForm action={savePromo} submit="Créer">
          <input type="hidden" name="mode" value="create" />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelCls}>
              <span>Numéro (IT…)</span>
              <input name="number" type="number" defaultValue={next} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Année d&apos;entrée en L1</span>
              <input name="entry_year" type="number" defaultValue={lastEntry} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Nom</span>
              <input name="name" placeholder="Optionnel, modifiable plus tard" className={inputCls} />
            </label>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
