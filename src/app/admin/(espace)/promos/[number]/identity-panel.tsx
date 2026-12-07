"use client";

import Image from "next/image";
import { useState, type FormEvent, type ReactNode } from "react";

/**
 * Identité de la promo : le formulaire reste celui de l'action serveur. L'aperçu lit les champs
 * au fil de la saisie (nom, couleurs) sans rien enregistrer.
 */
export function IdentityPanel({
  code,
  name: initialName,
  primary: initialPrimary,
  secondary: initialSecondary,
  logoUrl,
  levelLabel,
  rosterCount,
  form,
}: {
  code: string;
  name: string;
  primary: string;
  secondary: string;
  logoUrl: string | null;
  levelLabel: string;
  rosterCount: number;
  form: ReactNode;
}) {
  const [name, setName] = useState(initialName);
  const [primary, setPrimary] = useState(initialPrimary);
  const [secondary, setSecondary] = useState(initialSecondary);

  const onInput = (e: FormEvent<HTMLDivElement>) => {
    const t = e.target as HTMLInputElement;
    if (t.name === "name") setName(t.value);
    if (t.name === "color_primary") setPrimary(t.value);
    if (t.name === "color_secondary") setSecondary(t.value);
  };

  return (
    <div onInput={onInput} className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="rounded-2xl border border-line bg-surface p-5">{form}</div>

      <div className="space-y-2 lg:sticky lg:top-24 lg:self-start">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Aperçu en direct</p>
        <div
          className="relative overflow-hidden rounded-3xl p-5 text-white"
          style={{ background: `linear-gradient(140deg, ${primary}, color-mix(in srgb, ${primary} 60%, black))` }}
        >
          {logoUrl && (
            <Image src={logoUrl} alt="" fill sizes="300px" className="pointer-events-none object-cover opacity-15 grayscale" aria-hidden />
          )}
          <div className="relative">
            {logoUrl ? (
              <Image src={logoUrl} alt="" width={64} height={64} className="size-16 rounded-full border-[3px] border-white/85 object-cover" />
            ) : (
              <span className="grid size-16 place-items-center rounded-full border-[3px] border-white/85 font-display text-lg font-bold">
                {code}
              </span>
            )}
            <p className="mt-4 font-display text-xs tracking-widest">{code}</p>
            <p className="font-display text-2xl font-bold uppercase">{name || "Sans nom"}</p>
            <p className="mt-1 text-xs font-bold uppercase tracking-wider" style={{ color: secondary }}>
              {levelLabel} · {rosterCount} joueur{rosterCount > 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <p className="text-xs text-ink-soft">La carte se met à jour pendant la saisie, avant l&apos;enregistrement.</p>
      </div>
    </div>
  );
}
