"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LineIcon } from "./icons";
import { SlidingPill } from "./sliding-pill";
import styles from "./hall-of-fame-view.module.css";

export type LegendCard = {
  id: number;
  name: string;
  photo: string | null;
  color: string;
  promoLabel: string;
  promoHref: string;
  year: number;
  criteria: string[];
  citations: string[];
};

export type PromoPodium = {
  number: number;
  name: string;
  code: string;
  logo: string | null;
  color: string;
  href: string;
  year: number;
  titles: number;
  criteria: string[];
  citations: string[];
};

type Tab = "leg" | "pro";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** Hero doré + onglets « Légendes » (coverflow) et « Promos de légende » (socles). */
export function HallOfFameView({ legends, promos }: { legends: LegendCard[]; promos: PromoPodium[] }) {
  const tabs = ([legends.length > 0 && "leg", promos.length > 0 && "pro"].filter(Boolean) as Tab[]);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? "leg");
  const refs = useRef<Record<Tab, HTMLButtonElement | null>>({ leg: null, pro: null });
  const LABEL: Record<Tab, string> = { leg: "Légendes", pro: "Promos de légende" };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    setTab(next);
    refs.current[next]?.focus();
  };

  return (
    <>
      <section className={styles.hero}>
        <div className={styles.beams} aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4">
          <p className={styles.eyebrow}>Hall of Fame</p>
          <h1 className={styles.title}>Ceux qui restent</h1>
          <p className={styles.lead}>
            Chaque année, le jour de la finale, les admins font entrer 2 ou 3 noms au Hall of Fame. Seules les promos qui
            ont fini leurs études peuvent y entrer.
          </p>
          {tabs.length > 1 && (
            <div className={styles.tabs}>
              <div className={styles.seg} role="tablist" aria-label="Sections du Hall of Fame">
                <SlidingPill deps={tab} className="rounded-full bg-gold" />
                {tabs.map((t, i) => (
                  <button
                    key={t}
                    ref={(el) => {
                      refs.current[t] = el;
                    }}
                    role="tab"
                    id={`hof-t-${t}`}
                    aria-controls={`hof-p-${t}`}
                    aria-selected={tab === t}
                    tabIndex={tab === t ? 0 : -1}
                    data-tab
                    data-active={tab === t}
                    className={styles.tab}
                    onClick={() => setTab(t)}
                    onKeyDown={(e) => onKey(e, i)}
                  >
                    {LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {tabs.length === 0 && (
        <section className={styles.flowZone}>
          <p className={styles.empty}>
            Aucune entrée pour l&apos;instant. Les premières intronisations seront annoncées le jour d&apos;une finale.
          </p>
        </section>
      )}

      {tab === "leg" && legends.length > 0 && (
        <section
          key="leg"
          className={`${styles.flowZone} ${styles.panel}`}
          {...(tabs.length > 1 ? { role: "tabpanel", id: "hof-p-leg", "aria-labelledby": "hof-t-leg" } : {})}
        >
          <Coverflow legends={legends} />
        </section>
      )}

      {tab === "pro" && promos.length > 0 && (
        <section
          key="pro"
          className={`mx-auto max-w-6xl px-4 pb-6 pt-14 ${styles.panel}`}
          {...(tabs.length > 1 ? { role: "tabpanel", id: "hof-p-pro", "aria-labelledby": "hof-t-pro" } : {})}
        >
          <ul className={styles.podiums}>
            {promos.map((p) => (
              <li key={p.number} className={styles.podium}>
                <span className={styles.crest} style={{ background: p.logo ? "#fff" : p.color }}>
                  {p.logo ? (
                    <Image src={p.logo} alt={`Logo ${p.name}`} width={140} height={140} className="object-cover" />
                  ) : (
                    <span className="grid place-items-center font-display text-4xl font-bold text-white/80" aria-hidden>
                      {p.code}
                    </span>
                  )}
                </span>
                <b className="ebl-name">
                  {p.code} {p.name}
                </b>
                {p.titles > 0 && (
                  <div className={styles.stars} role="img" aria-label={`${p.titles} titre${p.titles > 1 ? "s" : ""}`}>
                    {Array.from({ length: p.titles }, (_, i) => (
                      <Star key={i} />
                    ))}
                  </div>
                )}
                <p className="mb-3 text-sm text-ink-soft">Entrée au Hall of Fame en {p.year}</p>
                <p className={styles.crit}>
                  {p.criteria.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </p>
                {p.citations.map((c) => (
                  <blockquote key={c} className={styles.quote}>
                    « {c} »
                  </blockquote>
                ))}
                <Link className={styles.btn} href={p.href}>
                  La fiche
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Coverflow({ legends }: { legends: LegendCard[] }) {
  const [cur, setCur] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const x0 = useRef<number | null>(null);
  const go = (i: number) => setCur(Math.max(0, Math.min(legends.length - 1, i)));
  const l = legends[cur];

  useEffect(() => {
    const mq = window.matchMedia("(width < 40rem)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return (
    <>
      <div
        className={styles.flow}
        tabIndex={0}
        role="region"
        aria-roledescription="carrousel"
        aria-label="Légendes : flèches gauche et droite pour parcourir"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") go(cur - 1);
          if (e.key === "ArrowRight") go(cur + 1);
        }}
        onPointerDown={(e) => (x0.current = e.clientX)}
        onPointerUp={(e) => {
          if (x0.current !== null && Math.abs(e.clientX - x0.current) > 40) go(cur + (e.clientX < x0.current ? 1 : -1));
          x0.current = null;
        }}
      >
        {legends.map((g, i) => {
          const o = i - cur;
          const a = Math.abs(o);
          return (
            <button
              key={g.id}
              type="button"
              className={styles.legend}
              aria-current={o === 0}
              aria-label={`${g.name}, ${g.promoLabel}`}
              tabIndex={o === 0 ? 0 : -1}
              onClick={() => go(i)}
              style={
                {
                  "--pc": g.color,
                  transform:
                    o === 0
                      ? "translateZ(60px)"
                      : `translateX(${o * (narrow ? 42 : 62)}%) translateZ(${-a * 140}px) rotateY(${-Math.sign(o) * 48}deg)`,
                  zIndex: 10 - a,
                  opacity: a > 2 ? 0 : 1,
                  filter: o === 0 ? "none" : "brightness(.5)",
                } as React.CSSProperties
              }
            >
              {g.photo ? (
                <Image src={g.photo} alt="" width={280} height={350} sizes="280px" />
              ) : (
                <span className={styles.init} aria-hidden>
                  {initials(g.name)}
                </span>
              )}
              <span className={styles.chip}>{g.year}</span>
              <span className={styles.info}>
                <b className="ebl-name">{g.name}</b>
                <small>{g.promoLabel}</small>
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.detail} aria-live="polite">
        <p className={styles.eyebrow}>{l.criteria.join(" · ")}</p>
        {l.citations.map((c) => (
          <p key={c} className="mt-2 italic">
            « {c} »
          </p>
        ))}
        <p className="mt-2">
          <Link href={l.promoHref}>{l.promoLabel} →</Link>
        </p>
      </div>

      {legends.length > 1 && (
        <div className={styles.ctrl}>
          <button type="button" className={styles.iconBtn} aria-label="Légende précédente" disabled={cur === 0} onClick={() => go(cur - 1)}>
            <LineIcon name="arrow" size={20} className="rotate-180" />
          </button>
          <output className={styles.pos}>
            {cur + 1} / {legends.length}
          </output>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label="Légende suivante"
            disabled={cur === legends.length - 1}
            onClick={() => go(cur + 1)}
          >
            <LineIcon name="arrow" size={20} />
          </button>
        </div>
      )}
    </>
  );
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor" aria-hidden>
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
    </svg>
  );
}
