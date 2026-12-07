import Link from "next/link";
import Image from "next/image";
import { getLeagueData } from "@/lib/data";
import { buildLeague, currentSeasonYear, levelOf, promoCode } from "@/lib/league";
import { getAllEbl } from "@/lib/allebl";
import { getHallOfFame, hallCandidates } from "@/lib/hall-of-fame";
import { adminTodos, type Todo, type TodoIcon } from "@/lib/admin-todo";
import { currentAdmin, supabaseServer } from "@/lib/supabase-server";
import { PromoBadge } from "@/components/promo-badge";
import { AdminIcon, type AdminIconName } from "../admin-icons";
import { SearchButton } from "../command-palette";
import { describer, type AuditEntry } from "./historique/describe";

const TZ = "Africa/Abidjan";
const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const dayKey = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ });
const shortDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: TZ });
const hourFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

const TODO_ICON: Record<TodoIcon, AdminIconName> = {
  ball: "ball",
  trophy: "trophy",
  vote: "vote",
  users: "users",
  camera: "camera",
  star: "star",
};

/** « aujourd'hui, 19:42 », « hier, 18:10 », sinon « 30 novembre ». */
function when(iso: string, now: Date) {
  const d = new Date(iso);
  const day = dayKey.format(d);
  if (day === dayKey.format(now)) return `aujourd'hui, ${hourFmt.format(d)}`;
  if (day === dayKey.format(new Date(now.getTime() - 86_400_000))) return `hier, ${hourFmt.format(d)}`;
  return shortDay.format(d);
}

export default async function AdminDashboard() {
  const now = new Date();
  const data = await getLeagueData();
  const league = buildLeague(data);
  const year = currentSeasonYear(now);
  const [admin, allebl, hall, db] = await Promise.all([currentAdmin(), getAllEbl(), getHallOfFame(), supabaseServer()]);

  const todos = adminTodos({
    league,
    data,
    year,
    allebl: allebl.settings,
    hallCandidates: hall.ready ? hallCandidates(league, hall.entries, year).length : null,
    now,
  });
  const urgent = todos.filter((t) => t.kind === "urgent");
  const donnees = todos.filter((t) => t.kind === "donnees");

  const season = league.edition(year) ?? league.editions.find((e) => e.status === "en_cours") ?? null;
  const seasonHref = season ? `/admin/editions/${season.start_year}` : "/admin/editions";
  const standings = season && season.poule.length > 0 ? league.standings(season) : [];
  const n = season?.teams.length ?? 0;
  const pouleTotal = Math.max(season?.poule.length ?? 0, (n * (n - 1)) / 2);
  const poulePlayed = season?.poule.filter((s) => s.winner !== null).length ?? 0;

  // Dernières actions : une transaction = une action.
  const { data: rows, error: auditError } = await db.from("audit_log").select("*").order("id", { ascending: false }).limit(60);
  const describe = describer(league, data);
  const recent: AuditEntry[][] = [];
  for (const r of (rows ?? []) as AuditEntry[]) {
    const last = recent.at(-1);
    if (last && last[0].tx === r.tx) last.push(r);
    else if (recent.length < 5) recent.push([r]);
    else break;
  }

  const username = admin?.user_metadata.username ?? admin?.email?.split("@")[0] ?? "";
  const firstUrgent = urgent[0];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal">{longDate.format(now)}</p>
          <h1 className="mt-1 font-display text-3xl font-bold uppercase">Bonjour {username}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {todos.length === 0
              ? "Rien à traiter : tout est à jour."
              : `${todos.length} chose${todos.length > 1 ? "s" : ""} à traiter.${firstUrgent ? ` La plus urgente : ${firstUrgent.title.charAt(0).toLowerCase()}${firstUrgent.title.slice(1)}.` : ""}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SearchButton />
          {season && (
            <Link
              href={`${seasonHref}#poule`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-strong"
            >
              <AdminIcon name="zap" size={18} />
              Saisir un résultat
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="todo-title" className="overflow-hidden rounded-2xl border border-line bg-surface lg:col-span-2">
          <h2 id="todo-title" className="flex items-center gap-2 px-5 pb-2 pt-4 font-display text-xl font-bold uppercase">
            À faire
            {todos.length > 0 && (
              <span className="rounded-full bg-gold px-2 py-0.5 font-sans text-xs font-bold text-night">{todos.length}</span>
            )}
          </h2>
          {todos.length === 0 ? (
            <p className="flex items-center gap-2 px-5 pb-5 text-sm text-ink-soft">
              <AdminIcon name="check" size={18} className="text-teal" />
              Aucun match en retard, aucune donnée manquante.
            </p>
          ) : (
            <>
              <TodoGroup label="Urgent" items={urgent} />
              <TodoGroup label="Données à compléter" items={donnees} />
            </>
          )}
        </section>

        <Link
          href={seasonHref}
          className="group relative flex min-h-56 flex-col justify-end overflow-hidden rounded-2xl bg-night p-5 text-white"
        >
          <Image src="/photos/all-ebl-arena.jpg" alt="" fill sizes="(min-width: 1024px) 300px, 100vw" className="object-cover opacity-40 transition-transform duration-500 group-hover:scale-105" />
          <span className="absolute inset-0 bg-gradient-to-t from-night via-night/60 to-transparent" aria-hidden />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{season ? "Saison en cours" : "Aucune saison en cours"}</p>
            <p className="mt-1 font-display text-3xl font-bold uppercase">{season?.label ?? "Éditions"}</p>
            {season && pouleTotal > 0 && (
              <>
                <p className="mt-1 text-sm text-white/80">
                  Poule · {poulePlayed} match{poulePlayed > 1 ? "s" : ""} sur {pouleTotal} joué{poulePlayed > 1 ? "s" : ""}
                </p>
                <div className="mt-3 h-1.5 rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round((100 * poulePlayed) / pouleTotal)}%` }} />
                </div>
              </>
            )}
            {season?.champion && <p className="mt-1 text-sm text-white/80">Champion : {promoCode(season.champion)}</p>}
            <p className="mt-3 flex items-center gap-1 text-sm font-semibold">
              {season ? "Ouvrir la saison" : "Voir les éditions"} <AdminIcon name="chevron" size={16} />
            </p>
          </div>
        </Link>
      </div>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold uppercase">Raccourcis</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Shortcut href={`${seasonHref}#poule`} icon="zap" title="Saisir un résultat" sub="Score, MVP, forfait" />
          <Shortcut href={`${seasonHref}#distinctions`} icon="medal" title="Ajouter une distinction" sub="MVP, DPOY, révélation…" />
          <Shortcut href="/admin/promos" icon="users" title="Promos et joueurs" sub="Effectifs, photos, logos" />
          <Shortcut href="/admin/accueil" icon="image" title="Page d'accueil" sub="Mode, diaporama" />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {standings.length > 0 && season && (
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 font-display text-xl font-bold uppercase">
              Poule {season.label} <span className="font-sans text-sm font-normal normal-case text-ink-soft">au pourcentage</span>
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-ink-soft">
                  <th className="pb-2 font-semibold">Promo</th>
                  <th className="pb-2 text-right font-semibold">V-D</th>
                  <th className="pb-2 text-right font-semibold">%</th>
                  <th className="pb-2 text-right font-semibold">Diff.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {standings.map((r) => (
                  <tr key={r.promo.number}>
                    <td className="py-2">
                      <span className="flex items-center gap-2">
                        <span className="w-4 text-ink-soft">{r.rank}</span>
                        <PromoBadge promo={r.promo} size={22} className="!rounded-md" />
                        {promoCode(r.promo)}
                        <span className="text-ink-soft">· {levelOf(r.promo, season.start_year)}</span>
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {r.wins}-{r.losses}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">{r.pct === null ? "–" : Math.round(r.pct)}</td>
                    <td className="py-2 text-right tabular-nums">{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <h2 className="font-display text-xl font-bold uppercase">Dernières modifications</h2>
            <Link href="/admin/historique" className="text-sm font-semibold text-teal hover:underline">
              Tout voir
            </Link>
          </div>
          {auditError || recent.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-ink-soft">Aucune modification enregistrée.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((g) => {
                const head = g[0];
                const actor = head.actor_name ?? "Système";
                return (
                  <li key={head.tx} className="flex items-start gap-3 px-5 py-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold uppercase text-ink-soft">
                      {actor.slice(0, 2)}
                    </span>
                    <div className="min-w-0 text-sm">
                      <p className="line-clamp-2">
                        <b>{actor}</b> {describe(head).sentence}
                        {g.length > 1 && <span className="text-ink-soft"> (+{g.length - 1})</span>}
                      </p>
                      <p className="text-xs text-ink-soft">{when(head.at, now)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function TodoGroup({ label, items }: { label: string; items: Todo[] }) {
  if (items.length === 0) return null;
  const urgent = items[0].kind === "urgent";
  return (
    <div>
      <p className="border-t border-line bg-surface-2/50 px-5 py-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">
        {label}
      </p>
      <ul className="divide-y divide-line">
        {items.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-5 py-3">
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                urgent ? "bg-red-100 text-red-700" : t.icon === "star" ? "bg-gold/20 text-ink" : "bg-teal-soft text-teal-strong"
              }`}
            >
              <AdminIcon name={TODO_ICON[t.icon]} size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              <p className="truncate text-xs text-ink-soft">{t.sub}</p>
            </div>
            <Link
              href={t.href}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-semibold transition-colors ${
                urgent ? "bg-teal text-white hover:bg-teal-strong" : "border border-line hover:border-teal hover:text-teal"
              }`}
            >
              {t.cta}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Shortcut({ href, icon, title, sub }: { href: string; icon: AdminIconName; title: string; sub: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-28 flex-col gap-1 rounded-2xl border border-line bg-surface p-4 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-teal"
    >
      <span className="mb-1 grid size-9 place-items-center rounded-xl bg-surface-2 text-teal">
        <AdminIcon name={icon} size={18} />
      </span>
      <b className="text-sm">{title}</b>
      <span className="text-xs text-ink-soft">{sub}</span>
    </Link>
  );
}
