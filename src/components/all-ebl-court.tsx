import Image from "next/image";
import { SIDE_LABEL, type ScoredCandidate, type Side } from "@/lib/allebl";
import { promoCode, promoName } from "@/lib/league";
import type { Player, Promo } from "@/lib/types";
import { PromoBadge } from "./promo-badge";
import styles from "./all-ebl-court.module.css";

/** Places sur le demi-terrain (panier en bas) : 3 extérieurs autour de l'arc, 2 intérieurs près du cercle. */
const SPOTS: Record<Side, { x: number; y: number }[]> = {
  ext: [
    { x: 50, y: 17 },
    { x: 17, y: 38 },
    { x: 83, y: 38 },
  ],
  int: [
    { x: 32, y: 68 },
    { x: 68, y: 68 },
  ],
};

type Elected = { ext: ScoredCandidate[]; int: ScoredCandidate[] };

/** Places sur le terrain entier en 3D : le meilleur extérieur devant au centre, les deux autres sur les côtés, les intérieurs au fond. */
const STAGE_SPOTS: Record<Side, { x: number; y: number }[]> = {
  ext: [
    { x: 50, y: 80 },
    { x: 22, y: 60 },
    { x: 78, y: 60 },
  ],
  int: [
    { x: 36, y: 28 },
    { x: 64, y: 28 },
  ],
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** L'All-Star EBL Team d'une saison : terrain 3D à partir des écrans moyens, demi-terrain à plat sur mobile. */
export function AllEblCourt(props: { team: Elected; players: Player[]; promos: Promo[]; showcase?: boolean }) {
  return (
    <>
      <div className="hidden md:block">
        <AllEblStage {...props} />
      </div>
      <div className="md:hidden">
        <FlatCourt {...props} />
      </div>
    </>
  );
}

function AllEblStage({ team, players, promos }: { team: Elected; players: Player[]; promos: Promo[] }) {
  const playerBy = new Map(players.map((p) => [p.id, p]));
  const promoBy = new Map(promos.map((p) => [p.number, p]));
  // Les intérieurs d'abord dans le DOM : ils sont au fond, les extérieurs passent devant.
  const five = (["int", "ext"] as const).flatMap((side) =>
    team[side].map((c, i) => ({ side, c, i, spot: STAGE_SPOTS[side][i] })),
  );

  return (
    <div className={styles.stage}>
      <div className={styles.scene}>
        <div className={styles.floor}>
          <svg viewBox="0 0 940 500" fill="none" stroke="#fff" strokeWidth="4" opacity="0.9" aria-hidden>
            <rect x="6" y="6" width="928" height="488" rx="6" />
            <path d="M470 6v488" />
            <circle cx="470" cy="250" r="60" />
            <rect x="6" y="170" width="190" height="160" fill="rgb(23 127 160 / 55%)" />
            <rect x="744" y="170" width="190" height="160" fill="rgb(23 127 160 / 55%)" />
            <path d="M6 30h140a220 220 0 0 1 0 440H6M934 30H794a220 220 0 0 0 0 440h140" />
          </svg>
          <ul className={styles.five} aria-label="Le cinq élu">
            {five.map(({ side, c, i, spot }) => {
              const p = playerBy.get(c.player_id);
              const promo = p && promoBy.get(p.promo);
              if (!p || !promo || !spot) return null;
              return (
                <li
                  key={`${side}-${p.id}`}
                  className={styles.star}
                  style={{ "--x": `${spot.x}%`, "--y": `${spot.y}%`, "--k": side === "ext" ? i : 3 + i } as React.CSSProperties}
                >
                  <div className={styles.card} style={{ "--pc": promo.color_primary } as React.CSSProperties}>
                    {p.photo_url ? (
                      <Image src={p.photo_url} alt="" width={150} height={200} sizes="150px" className={styles.photo} />
                    ) : (
                      <span className={styles.initials} aria-hidden>
                        {initials(p.full_name)}
                      </span>
                    )}
                    <span className={styles.side}>{side === "ext" ? "EXT" : "INT"}</span>
                    <span className={styles.score} title="Score sur 100">
                      <span className="sr-only">Score : </span>
                      {Math.round(c.score)}
                    </span>
                    <span className={styles.label}>
                      <b title={p.full_name}>{p.full_name}</b>
                      <span>
                        {promoCode(promo)} · {SIDE_LABEL[side]}
                      </span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

function FlatCourt({ team, players, promos, showcase = false }: { team: Elected; players: Player[]; promos: Promo[]; showcase?: boolean }) {
  const playerBy = new Map(players.map((p) => [p.id, p]));
  const promoBy = new Map(promos.map((p) => [p.number, p]));

  return (
    <div
      data-all-ebl-court={showcase ? "showcase" : undefined}
      className={showcase ? "relative isolate w-full overflow-hidden" : "relative mx-auto aspect-[15/14] w-full max-w-xl overflow-hidden rounded-2xl border-2 border-gold shadow-lg"}
      style={showcase ? undefined : { background: "linear-gradient(180deg, #c98f55, #b07440)" }}
    >
      <svg viewBox="0 0 150 140" preserveAspectRatio={showcase ? "none" : undefined} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <g fill="none" stroke="rgb(255 255 255 / 0.8)" strokeWidth="0.9">
          <rect x="2" y="2" width="146" height="136" />
          <path d="M51 138V80h48v58" fill="#15191d" fillOpacity="0.45" />
          <circle cx="75" cy="80" r="18" />
          <path d="M12 138v-26a63 63 0 0 1 126 0v26" />
          <path d="M57 2a18 18 0 0 0 36 0" />
          <line x1="66" y1="132" x2="84" y2="132" strokeWidth="1.4" />
          <circle cx="75" cy="128" r="3.2" stroke="#e8762b" strokeWidth="1.2" />
        </g>
      </svg>

      {(["ext", "int"] as const).flatMap((side) =>
        team[side].map((c, i) => {
          const p = playerBy.get(c.player_id);
          const promo = p && promoBy.get(p.promo);
          const spot = SPOTS[side][i];
          if (!p || !promo || !spot) return null;
          return (
            <div
              key={`${side}-${p.id}`}
              data-court-player={showcase ? "" : undefined}
              className={showcase ? "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" : "absolute flex w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center sm:w-28"}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              <span data-player-portrait={showcase ? "" : undefined} className="relative rounded-full p-0.5 shadow-lg" style={{ background: promo.color_secondary }}>
                {p.photo_url ? (
                  <Image
                    src={p.photo_url}
                    alt=""
                    width={68}
                    height={68}
                    className="h-[52px] w-[52px] rounded-full object-cover object-top sm:h-[68px] sm:w-[68px]"
                  />
                ) : (
                  <span
                    className="flex h-[52px] w-[52px] items-center justify-center rounded-full font-display font-bold text-white sm:h-[68px] sm:w-[68px]"
                    style={{ background: promo.color_primary }}
                  >
                    {promoCode(promo)}
                  </span>
                )}
                <span className="absolute -bottom-1 -right-2">
                  <PromoBadge promo={promo} size={24} className="rounded-md ring-2 ring-white/70" />
                </span>
              </span>
              <span
                data-player-name={showcase ? "" : undefined}
                className={showcase ? "mt-1 max-w-full rounded px-1.5 py-1 font-display font-bold uppercase leading-tight text-white shadow" : "mt-1 max-w-full truncate rounded px-1.5 py-0.5 font-display text-[0.7rem] font-bold uppercase leading-tight text-white shadow sm:text-xs"}
                style={{ background: showcase ? "#16181b" : promo.color_primary }}
                title={`${p.full_name} · ${promoName(promo)}`}
              >
                {p.full_name}
              </span>
              <span className="text-[0.6rem] font-semibold uppercase tracking-wider text-white drop-shadow sm:text-[0.65rem]">
                {SIDE_LABEL[side]}
              </span>
            </div>
          );
        }),
      )}
    </div>
  );
}
