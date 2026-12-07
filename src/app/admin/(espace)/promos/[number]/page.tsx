import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeagueData } from "@/lib/data";
import { AWARDS } from "@/lib/awards";
import { buildLeague, currentSeasonYear, levelOf, promoCode, promoSlug } from "@/lib/league";
import type { Player } from "@/lib/types";
import { PromoBadge } from "@/components/promo-badge";
import { deletePlayer, savePlayer, savePromo } from "../../../actions";
import { ImageInput } from "../../../image-input";
import { ActionForm, DeleteButton, inputCls, labelCls } from "../../../form";
import { AdminIcon } from "../../../admin-icons";
import { AdminTabs } from "../../../admin-tabs";
import { RosterBrowser, type RosterItem } from "./roster-browser";
import { IdentityPanel } from "./identity-panel";

type Props = { params: Promise<{ number: string }> };

const POSITIONS = ["Meneur", "Arrière", "Ailier", "Ailier fort", "Intérieur", "Pivot"];

export default async function AdminPromo({ params }: Props) {
  const n = Number((await params).number);
  const data = await getLeagueData();
  const league = buildLeague(data);
  const promo = league.promo(n);
  if (!promo) notFound();
  const roster = data.players.filter((p) => p.promo === n).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const level = levelOf(promo, currentSeasonYear());
  const levelLabel = level ?? "Hors saison";
  const titles = league.editions.filter((e) => e.champion?.number === n).sort((a, b) => b.start_year - a.start_year);
  const awards = league.editions
    .flatMap((e) => e.awards.filter((a) => a.promo.number === n).map((a) => ({ e, a })))
    .sort((x, y) => y.e.start_year - x.e.start_year);
  const withoutPhoto = roster.filter((p) => !p.photo_url).length;

  const items: RosterItem[] = roster.map((p) => ({
    id: p.id,
    name: p.full_name,
    position: p.position,
    captain: p.is_captain,
    starter: p.is_starter,
    photo: p.photo_url,
    color: promo.color_primary,
    form: (
      <div className="space-y-4">
        <PlayerForm promo={n} player={p} />
        <DeleteButton
          action={deletePlayer}
          fields={{ id: p.id }}
          confirmText={`Supprimer ${p.full_name} ? Ses distinctions seront aussi supprimées.`}
        />
      </div>
    ),
  }));

  const banner = (
    <div
      className="relative flex items-end gap-4 overflow-hidden rounded-3xl p-6 text-white"
      style={{ background: `linear-gradient(140deg, ${promo.color_primary}, color-mix(in srgb, ${promo.color_primary} 60%, black))` }}
    >
      {promo.team_photo_url && (
        <Image src={promo.team_photo_url} alt="" fill sizes="(min-width: 896px) 896px, 100vw" className="object-cover opacity-45" />
      )}
      <div className="relative flex w-full items-end gap-4">
        <PromoBadge promo={promo} size={76} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-widest text-white/80">
            {levelLabel} · entrée en {promo.entry_year}
          </p>
          <h1 className="font-display text-3xl font-bold uppercase">
            {promoCode(promo)} · {promo.name ?? "Sans nom"}
          </h1>
          <p className="text-sm text-white/85">
            {titles.length ? `Championne ${titles.length} fois` : "Pas encore de titre"}
          </p>
        </div>
        <Link
          href={`/promos/${promoSlug(promo)}`}
          target="_blank"
          className="hidden shrink-0 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-sm font-semibold sm:inline-flex"
        >
          Page publique ↗
        </Link>
      </div>
    </div>
  );

  const identite = (
    <IdentityPanel
      code={promoCode(promo)}
      name={promo.name ?? ""}
      primary={promo.color_primary}
      secondary={promo.color_secondary}
      logoUrl={promo.logo_url}
      levelLabel={levelLabel}
      rosterCount={roster.length}
      form={
        <ActionForm action={savePromo}>
          <input type="hidden" name="number" value={promo.number} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              <span>Nom</span>
              <input name="name" defaultValue={promo.name ?? ""} className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Année d&apos;entrée en L1</span>
              <span className="block text-xs font-normal text-ink-soft">Sert à calculer le niveau (L1 à M2) de chaque saison</span>
              <input name="entry_year" type="number" defaultValue={promo.entry_year} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Couleur principale</span>
              <input name="color_primary" type="color" defaultValue={promo.color_primary} className="h-11 w-full rounded-lg" />
            </label>
            <label className={labelCls}>
              <span>Couleur secondaire</span>
              <input name="color_secondary" type="color" defaultValue={promo.color_secondary} className="h-11 w-full rounded-lg" />
            </label>
          </div>
          <div className={labelCls}>
            <span>Logo {promo.logo_url ? "(remplacer)" : ""}</span>
            <ImageInput name="logo" />
          </div>
          {promo.logo_url && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_logo" /> Retirer le logo (l&apos;écusson généré le remplace)
            </label>
          )}
          <div className={labelCls}>
            <span>Photo d&apos;équipe {promo.team_photo_url ? "(remplacer)" : ""} : affichée en bannière sur la fiche</span>
            <ImageInput name="team_photo" />
          </div>
          {promo.team_photo_url && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_team_photo" /> Retirer la photo d&apos;équipe
            </label>
          )}
        </ActionForm>
      }
    />
  );

  const palmares = (
    <div className="space-y-4">
      <Card title="Titres">
        {titles.length === 0 ? (
          <p className="text-sm text-ink-soft">Aucun titre de championne pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-line">
            {titles.map((e) => (
              <li key={e.start_year} className="flex items-center gap-3 py-3 text-sm">
                <AdminIcon name="trophy" className="text-gold" />
                <span className="flex-1">
                  <strong>Championne {e.label}</strong>
                  {levelOf(promo, e.start_year) && <span className="text-ink-soft"> · {levelOf(promo, e.start_year)}</span>}
                </span>
                <Link href={`/admin/editions/${e.start_year}`} className="text-sm font-semibold text-teal">
                  Voir l&apos;édition →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Distinctions">
        {awards.length === 0 ? (
          <p className="text-sm text-ink-soft">Aucune distinction enregistrée.</p>
        ) : (
          <ul className="divide-y divide-line">
            {awards.map(({ e, a }) => (
              <li key={a.id} className="flex items-center gap-3 py-3 text-sm">
                <AdminIcon name="medal" />
                <span className="flex-1">
                  <strong>{AWARDS[a.type].label}</strong> : {a.player.full_name}
                  <span className="text-ink-soft"> · {e.label}</span>
                </span>
                <Link href={`/admin/editions/${e.start_year}#distinctions`} className="text-sm font-semibold text-teal">
                  Voir →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-xs text-ink-soft">
        Lecture seule : le palmarès se calcule à partir des éditions. Pour le corriger, passe par la page de l&apos;édition.
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      {banner}
      <AdminTabs
        label="Sections de la promo"
        anchors={{ "nouveau-joueur": "effectif" }}
        prefixes={{ "joueur-": "effectif" }}
        tabs={[
          {
            id: "effectif",
            label: "Effectif",
            badge: roster.length || undefined,
            content: (
              <RosterBrowser
                items={items}
                withoutPhoto={withoutPhoto}
                addForm={
                  <div className="space-y-2">
                    <p className="text-sm text-ink-soft">
                      N&apos;ajoute une photo qu&apos;avec l&apos;accord du joueur. L&apos;effectif s&apos;affiche sur le site à partir de 5 joueurs.
                    </p>
                    <PlayerForm promo={n} />
                  </div>
                }
              />
            ),
          },
          { id: "identite", label: "Identité", content: identite },
          { id: "palmares", label: "Palmarès", content: palmares },
        ]}
      />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="mb-2 font-display text-xl font-bold uppercase">{title}</h2>
      {children}
    </section>
  );
}

function PlayerForm({ promo, player }: { promo: number; player?: Player }) {
  return (
    <ActionForm action={savePlayer} submit={player ? "Enregistrer" : "Ajouter"}>
      {player && <input type="hidden" name="id" value={player.id} />}
      <input type="hidden" name="promo" value={promo} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          <span>Nom complet</span>
          <input name="full_name" defaultValue={player?.full_name ?? ""} required className={inputCls} />
        </label>
        <label className={labelCls}>
          <span>Poste</span>
          <select name="position" defaultValue={player?.position ?? ""} className={inputCls}>
            <option value="">Non précisé</option>
            {POSITIONS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_captain" defaultChecked={player?.is_captain ?? false} /> Capitaine de la promo
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_starter" defaultChecked={player?.is_starter ?? false} /> Dans le 5 de départ (placé sur
        le terrain, sans mention visible)
      </label>
      <div className={labelCls}>
        <span>Photo {player?.photo_url ? "(remplacer)" : ""}</span>
        <ImageInput name="photo" />
      </div>
      {player?.photo_url && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remove_photo" /> Retirer la photo
        </label>
      )}
    </ActionForm>
  );
}
