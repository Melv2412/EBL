"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { EXT_COUNT, INT_COUNT, type BallotPlayer, type Side } from "@/lib/allebl";
import type { VoteState } from "@/app/vote/actions";
import { BouncingBall, LineIcon } from "./icons";
import { SlidingPill } from "./sliding-pill";
import styles from "./ballot.module.css";

const LIMIT: Record<Side, number> = { ext: EXT_COUNT, int: INT_COUNT };
const TITLE: Record<Side, string> = { ext: "Extérieurs", int: "Intérieurs" };

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
const promoLabel = (p: BallotPlayer) => `IT${p.promo.number}${p.promo.name ? ` ${p.promo.name}` : ""}`;

/**
 * Bulletin All-EBL : 3 extérieurs + 2 intérieurs. Un joueur candidat des deux côtés
 * ne peut être choisi qu'une fois. Les joueurs de `lockedPromo` (le capitaine) sont grisés.
 */
export function Ballot({
  action,
  hidden,
  candidates,
  lockedPromo,
  season,
}: {
  action: (state: VoteState, fd: FormData) => Promise<VoteState>;
  hidden: Record<string, string | number>;
  candidates: Record<Side, BallotPlayer[]>;
  lockedPromo?: number;
  /** Saison affichée près du bouton, ex. « 2025-26 ». */
  season?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const [picked, setPicked] = useState<Record<Side, number[]>>({ ext: [], int: [] });
  const [side, setSide] = useState<Side>("ext");
  const [query, setQuery] = useState("");

  if (state?.ok) {
    return (
      <div className="rounded-2xl border border-teal bg-teal-soft p-8 text-center">
        <p className="font-display text-3xl font-bold uppercase">🏀 {state.ok}</p>
        <p className="mt-2 text-ink-soft">Les résultats seront publiés à la fin du vote.</p>
      </div>
    );
  }

  const toggle = (s: Side, id: number) =>
    setPicked((cur) => {
      const list = cur[s];
      if (list.includes(id)) return { ...cur, [s]: list.filter((x) => x !== id) };
      if (list.length >= LIMIT[s]) return cur;
      return { ...cur, [s]: [...list, id] };
    });

  const complete = picked.ext.length === EXT_COUNT && picked.int.length === INT_COUNT;
  const byId = new Map([...candidates.ext, ...candidates.int].map((p) => [p.id, p]));
  const both = candidates.ext.some((p) => candidates.int.some((q) => q.id === p.id));
  const other: Side = side === "ext" ? "int" : "ext";
  const words = fold(query).split(/\s+/).filter(Boolean);
  const list = candidates[side].filter((p) => {
    const hay = fold(`${p.full_name} it${p.promo.number} ${p.promo.name ?? ""} ${p.position ?? ""}`);
    return words.every((w) => hay.includes(w));
  });
  const slots = (["ext", "int"] as const).flatMap((s) =>
    Array.from({ length: LIMIT[s] }, (_, i) => ({ side: s, player: byId.get(picked[s][i]) ?? null })),
  );

  return (
    <form action={formAction} className="pb-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {(["ext", "int"] as const).flatMap((s) => picked[s].map((id) => <input key={s + id} type="hidden" name={s} value={id} />))}

      {both && (
        <p className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-ink-soft">
          Certains joueurs jouent aussi bien dehors que dedans : ils apparaissent dans les deux listes, mais tu ne
          peux les choisir qu&apos;une fois.
        </p>
      )}

      <div className={styles.tools}>
        <div className={styles.sides} role="group" aria-label="Côté du terrain">
          <SlidingPill deps={side} className="rounded-full bg-surface shadow" />
          {(["ext", "int"] as const).map((s) => (
            <button
              key={s}
              type="button"
              data-tab
              data-active={side === s}
              aria-pressed={side === s}
              className={styles.side}
              onClick={() => setSide(s)}
            >
              {TITLE[s]}
              <span className={styles.count}>
                {picked[s].length}/{LIMIT[s]}
              </span>
            </button>
          ))}
        </div>
        <label className={styles.search}>
          <span className="sr-only">Chercher un joueur</span>
          <LineIcon name="search" size={18} />
          <input type="search" placeholder="Nom, promo…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <ul className={styles.grid} aria-label={TITLE[side]}>
        {list.length === 0 && <li className={styles.empty}>Personne ne correspond.</li>}
        {list.map((p) => {
          const on = picked[side].includes(p.id);
          const locked = p.promo.number === lockedPromo;
          const elsewhere = picked[other].includes(p.id);
          const full = !on && picked[side].length >= LIMIT[side];
          const disabled = locked || elsewhere || full;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => toggle(side, p.id)}
                disabled={disabled}
                aria-pressed={on}
                className={styles.card}
                style={{ "--pc": p.promo.color_primary } as React.CSSProperties}
              >
                <span className={styles.flip}>
                  <span className={styles.front}>
                    {p.photo_url ? (
                      <Image src={p.photo_url} alt="" width={240} height={240} sizes="(max-width: 640px) 50vw, 200px" />
                    ) : (
                      <span className={styles.initials}>{initials(p.full_name)}</span>
                    )}
                  </span>
                  <span className={styles.back} aria-hidden>
                    <LineIcon name="check" size={38} />
                    Choisi
                  </span>
                </span>
                <span className={styles.name}>
                  <b className="ebl-name line-clamp-2">{p.full_name}</b>
                  <small>
                    {promoLabel(p)}
                    {p.position && ` · ${p.position}`}
                  </small>
                  {locked && <span className={styles.note}>Ta promo</span>}
                  {elsewhere && !locked && <span className={styles.note}>Déjà choisi</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className={styles.tray}>
        <div className={styles.trayIn}>
          <ol className={styles.slots} aria-label="Ton 5">
            {slots.map(({ side: s, player }, i) => (
              <li key={player ? `${s}-${player.id}` : `${s}-empty-${i}`} className={styles.slot} data-full={player ? "true" : undefined}>
                {player &&
                  (player.photo_url ? (
                    <Image src={player.photo_url} alt="" width={58} height={58} />
                  ) : (
                    <span className={styles.initials} style={{ "--pc": player.promo.color_primary } as React.CSSProperties}>
                      {initials(player.full_name)}
                    </span>
                  ))}
                <span className={styles.slotLabel}>
                  {player ? player.full_name.split(/\s+/)[0] : s === "ext" ? "EXT" : "INT"}
                  {player && <span className="sr-only"> ({TITLE[s].slice(0, -1).toLowerCase()})</span>}
                </span>
              </li>
            ))}
          </ol>
          <div className={styles.act}>
            <p className={styles.msg} aria-live="polite">
              {season && <b>Saison {season} · </b>}
              {complete ? "Ton équipe est complète." : `Choisis ${EXT_COUNT} extérieurs et ${INT_COUNT} intérieurs.`}
            </p>
            <Submit disabled={!complete} />
          </div>
        </div>
        {state?.error && (
          <p role="alert" className="mt-2 text-center font-medium text-red-300">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={disabled || pending} className={styles.submit}>
      {pending ? <BouncingBall size={12} className="-my-3 align-middle" /> : "Valider mon vote"}
    </button>
  );
}
