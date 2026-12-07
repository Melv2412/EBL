import Image from "next/image";
import { AWARDS, awardDetail, awardRank } from "@/lib/awards";
import { levelOf, promoCode, promoName, type AwardView } from "@/lib/league";
import type { AwardType } from "@/lib/types";
import { PromoBadge } from "./promo-badge";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** Médaillon cerclé d'or : photo du joueur, sinon ses initiales aux couleurs de la promo. */
function Medallion({ a }: { a: AwardView }) {
  return (
    <span
      className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full shadow-lg ring-[3px] ring-gold ring-offset-2 ring-offset-surface"
      style={{ background: a.promo.color_primary }}
    >
      {a.player.photo_url ? (
        <Image src={a.player.photo_url} alt="" width={80} height={80} className="h-full w-full object-cover object-top" />
      ) : (
        <span className="font-display text-2xl font-bold text-white/80" aria-hidden>
          {initials(a.player.full_name)}
        </span>
      )}
    </span>
  );
}

function Card({ a, year }: { a: AwardView; year: number }) {
  const detail = awardDetail(a);
  return (
    <li className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-5">
      <Medallion a={a} />
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{AWARDS[a.type].label}</p>
        <p className="ebl-name mt-0.5 font-display text-2xl font-bold uppercase leading-tight">{a.player.full_name}</p>
        <p className="flex items-center gap-1.5 text-sm text-ink-soft">
          <PromoBadge promo={a.promo} size={18} className="rounded" />
          <span>
            {promoCode(a.promo)} {promoName(a.promo)}
            {a.type === "revelation" && ` · en ${levelOf(a.promo, year)}`}
            {a.player.position && ` · ${a.player.position}`}
          </span>
        </p>
        {detail && <p className="mt-0.5 font-display text-lg font-bold text-ink">{detail}</p>}
      </div>
    </li>
  );
}

/** Distinction pas encore décernée : médaillon « ? ». */
function Pending({ type, when }: { type: AwardType; when: string }) {
  return (
    <li className="flex items-center gap-4 rounded-2xl border border-dashed border-line bg-surface/60 p-5">
      <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-surface-2 font-display text-3xl font-bold text-ink-soft ring-[3px] ring-gold/40 ring-offset-2 ring-offset-surface">
        ?
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{AWARDS[type].label}</p>
        <p className="mt-0.5 font-display text-2xl font-bold uppercase leading-tight text-ink-soft">À désigner</p>
        <p className="text-sm text-ink-soft">{when} · Désigné par le jury</p>
      </div>
    </li>
  );
}

const PENDING: AwardType[] = ["mvp", "mvp_finale"];

/**
 * Distinctions d'une édition : le tournoi, puis les concours.
 * `pendingWhen` (édition en cours) : affiche un « ? » pour le MVP et le MVP de la finale pas encore désignés.
 */
export function AwardsGrid({ awards, year, pendingWhen }: { awards: AwardView[]; year: number; pendingWhen?: string }) {
  const sorted = [...awards].sort((x, y) => awardRank(x.type) - awardRank(y.type) || x.id - y.id);
  const tournoi = sorted.filter((a) => AWARDS[a.type].category === "tournoi");
  const concours = sorted.filter((a) => AWARDS[a.type].category === "concours");
  const pending = pendingWhen ? PENDING.filter((t) => !awards.some((a) => a.type === t)) : [];

  return (
    <div className="space-y-10">
      {(tournoi.length > 0 || pending.length > 0) && (
        <ul className="grid gap-4 md:grid-cols-2">
          {tournoi.map((a) => (
            <Card key={a.id} a={a} year={year} />
          ))}
          {pending.map((t) => (
            <Pending key={t} type={t} when={pendingWhen!} />
          ))}
        </ul>
      )}
      {concours.length > 0 && (
        <div>
          <h3 className="mb-4 font-display text-2xl font-bold uppercase">Concours</h3>
          <ul className="grid gap-4 md:grid-cols-2">
            {concours.map((a) => (
              <Card key={a.id} a={a} year={year} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
