"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentAdmin, supabaseServer } from "@/lib/supabase-server";
import { getLeagueData } from "@/lib/data";
import { buildLeague, LEVELS } from "@/lib/league";
import { rankPoule } from "@/lib/standings";
import { isHomeMode, type HomeSettings } from "@/lib/home-settings";
import { HOME_SLIDES, orderedHomeSlides } from "@/lib/home-slides";
import { randomUUID } from "node:crypto";
import { CRITERION_LABEL, isPlayerCriterion, isPromoCriterion } from "@/lib/hall-of-fame";
import { FORFEIT_SCORE, MATCH_STATS, MAX_MATCH_STATS, type MatchStat, type MatchStatKey } from "@/lib/types";

export type FormState = { ok?: string; error?: string } | null;

const MAX_UPLOAD = 6 * 1024 * 1024;

// ---------- utilitaires ----------

function text(fd: FormData, key: string) {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
}

function int(fd: FormData, key: string) {
  const v = text(fd, key);
  if (v === null) return null;
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) throw new Error(`« ${key} » doit être un nombre.`);
  return n;
}

async function adminDb() {
  if (!(await currentAdmin())) throw new Error("Session expirée : reconnecte-toi.");
  return supabaseServer();
}

/** Toutes les pages publiques se recalculent après une modification. */
function publish() {
  revalidatePath("/", "layout");
}

async function run(fn: () => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn();
    publish();
    return { ok };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inconnue." };
  }
}

function check<T>(res: { error: { message: string } | null; data?: T | null }) {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Envoie une image dans le bucket `media` et renvoie son URL publique, ou null si aucun fichier. */
async function upload(db: Awaited<ReturnType<typeof supabaseServer>>, file: FormDataEntryValue | null, folder: string) {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!file.type.startsWith("image/")) throw new Error("Le fichier doit être une image.");
  if (file.size > MAX_UPLOAD) throw new Error("Image trop lourde (6 Mo max).");
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${folder}/${Date.now()}.${ext}`;
  check(await db.storage.from("media").upload(path, file, { contentType: file.type, upsert: false }));
  return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}

/** Aligne une liste « promos d'une édition » sur la sélection : n'ajoute et ne retire que la différence. */
async function syncPromos(
  db: Awaited<ReturnType<typeof supabaseServer>>,
  table: "edition_teams" | "semifinalists",
  year: number,
  chosen: number[],
) {
  const current = check<{ promo: number }[]>(await db.from(table).select("promo").eq("edition_year", year)).map((r) => r.promo);
  const added = chosen.filter((p) => !current.includes(p));
  const removed = current.filter((p) => !chosen.includes(p));
  if (added.length) check(await db.from(table).insert(added.map((promo) => ({ edition_year: year, promo }))));
  if (removed.length) check(await db.from(table).delete().eq("edition_year", year).in("promo", removed));
}

// ---------- session ----------

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const db = await supabaseServer();
  // On se connecte avec un identifiant (« Melv2412 ») : Supabase attend un e-mail,
  // d'où une adresse technique qui ne reçoit jamais de courrier.
  const login = String(fd.get("login") ?? "").trim().toLowerCase();
  const { error } = await db.auth.signInWithPassword({
    email: login.includes("@") ? login : `${login}@admin.ebl.local`,
    password: String(fd.get("password") ?? ""),
  });
  if (error) return { error: "Identifiant ou mot de passe incorrect." };
  if (!(await currentAdmin())) {
    await db.auth.signOut();
    return { error: "Ce compte n'a pas les droits d'administration." };
  }
  redirect("/admin");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await currentAdmin();
  if (!admin?.email) return { error: "Session expirée : reconnecte-toi." };
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next.length < 10) return { error: "Le nouveau mot de passe doit faire au moins 10 caractères." };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "Les deux nouveaux mots de passe ne correspondent pas." };
  if (next === current) return { error: "Le nouveau mot de passe doit être différent de l'ancien." };

  const db = await supabaseServer();
  // On revérifie l'ancien mot de passe : une session ouverte sur un téléphone prêté ne suffit pas.
  const { error: wrong } = await db.auth.signInWithPassword({ email: admin.email, password: current });
  if (wrong) return { error: "Mot de passe actuel incorrect." };
  const { error } = await db.auth.updateUser({ password: next });
  if (error) return { error: error.message };
  return { ok: "Mot de passe changé." };
}

export async function signOut() {
  const db = await supabaseServer();
  await db.auth.signOut();
  redirect("/admin/connexion");
}

export async function saveHomeSettings(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const mode = String(fd.get("home_mode") ?? "");
    if (!isHomeMode(mode)) throw new Error("Choisis un mode d'affichage valide.");
    const current = check<HomeSettings>(await db.from("homepage_settings").select("*").eq("id", true).single());
    const imagesReady = "slides" in current;
    const currentSlides = current.slides ?? orderedHomeSlides(current.slide_order);
    const available = new Map([...HOME_SLIDES, ...currentSlides].map((slide) => [slide.id, slide]));
    const slide_order = fd.getAll("slide").map(String);
    if (
      new Set(slide_order).size !== slide_order.length ||
      slide_order.some((id) => !available.has(id))
    ) throw new Error("La liste des photos a changé. Recharge la page avant d'enregistrer.");
    const image = fd.get("new_slide");
    const hasImage = image instanceof File && image.size > 0;
    if (!imagesReady && (hasImage || slide_order.length !== HOME_SLIDES.length)) {
      throw new Error("Applique la migration 0011_homepage_slides.sql pour ajouter ou retirer des photos.");
    }
    if (hasImage && !["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
      throw new Error("Choisis une photo JPEG, PNG ou WebP.");
    }

    if (mode === "final" || mode === "champion") {
      const league = buildLeague(await getLeagueData());
      if (mode === "final" && !league.editions.some((edition) => edition.final && edition.final.winner === null)) {
        throw new Error("Aucune finale en attente de résultat.");
      }
      if (mode === "champion" && !league.editions.some((edition) => edition.champion)) {
        throw new Error("Aucun champion connu.");
      }
    }
    const slides = slide_order.map((id) => {
      const slide = available.get(id)!;
      const coordinate = (axis: "x" | "y") => {
        const value = fd.get(`focus_${axis}_${id}`);
        if (value === null) return slide.position?.[axis] ?? 50;
        if (!imagesReady) throw new Error("Applique la migration 0011_homepage_slides.sql pour enregistrer le cadrage.");
        if (typeof value !== "string" || value.trim() === "") throw new Error("Cadrage invalide.");
        const result = Number(value);
        if (!Number.isFinite(result) || result < 0 || result > 100) throw new Error("Le cadrage doit être compris entre 0 et 100.");
        return result;
      };
      return { ...slide, position: { x: coordinate("x"), y: coordinate("y") } };
    });
    if (hasImage) {
      const id = randomUUID();
      const src = await upload(db, image, `diaporama/${id}`);
      if (src) {
        slides.push({ id, src, position: { x: 50, y: 50 } });
        slide_order.push(id);
      }
    }
    check(await db.from("homepage_settings").update({ mode, slide_order, ...(imagesReady ? { slides } : {}) }).eq("id", true).select("id").single());
    return "Affichage de l'accueil enregistré.";
  });
}

// ---------- éditions ----------

export async function saveEdition(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const start_year = int(fd, "start_year");
    if (!start_year) throw new Error("Année de début obligatoire.");
    const row = {
      start_year,
      status: text(fd, "status") ?? "a_completer",
      final_date: text(fd, "final_date"),
      final_time: text(fd, "final_time"),
      venue: text(fd, "venue"),
      summary: text(fd, "summary"),
    };
    if (fd.get("mode") === "create") {
      const res = await db.from("editions").insert(row);
      if (res.error?.code === "23505") throw new Error(`L'édition ${start_year} existe déjà.`);
      check(res);
      const done = ["Édition créée"];
      if (fd.get("register_teams")) {
        // Promos en cours d'études cette saison (L1 à M2), pas les anciens.
        const promos = check<{ number: number; entry_year: number }[]>(await db.from("promos").select("number, entry_year"));
        const current = promos
          .filter((p) => start_year - p.entry_year >= 0 && start_year - p.entry_year < LEVELS.length)
          .map((p) => p.number);
        if (current.length) {
          await syncPromos(db, "edition_teams", start_year, current);
          done.push(`${current.length} équipes inscrites`);
        }
      }
      if (fd.get("create_poule")) {
        const created = await insertPoule(db, start_year);
        if (created) done.push(`${created} matchs de poule créés`);
      }
      return `${done.join(", ")}.`;
    }
    check(await db.from("editions").update(row).eq("start_year", start_year));
    return "Édition enregistrée.";
  });
}

export async function deleteEdition(fd: FormData) {
  const db = await adminDb();
  check(await db.from("editions").delete().eq("start_year", int(fd, "start_year")));
  publish();
  redirect("/admin/editions");
}

// ---------- séries (poule, demi, finale) ----------

type GameInput = {
  game_no: number;
  score_a: number;
  score_b: number;
  mvp_player_id: number | null;
  mvp_stats: MatchStat[];
  forfeit_promo?: number | null;
};

/**
 * Manches saisies (score_a_1, score_b_1, …) : seules les manches complètes comptent.
 * Forfait (forfeit_1 = a | b) : 20-0 pour l'autre équipe, sans MVP.
 */
function gamesFrom(fd: FormData, bestOf: number, promoA: number, promoB: number) {
  const games: GameInput[] = [];
  for (let n = 1; n <= bestOf; n++) {
    const forfeit = text(fd, `forfeit_${n}`);
    if (forfeit === "a" || forfeit === "b") {
      games.push({
        game_no: n,
        score_a: forfeit === "a" ? 0 : FORFEIT_SCORE,
        score_b: forfeit === "b" ? 0 : FORFEIT_SCORE,
        mvp_player_id: null,
        mvp_stats: [],
        forfeit_promo: forfeit === "a" ? promoA : promoB,
      });
      continue;
    }
    const a = int(fd, `score_a_${n}`);
    const b = int(fd, `score_b_${n}`);
    const mvp = mvpFrom(fd, n);
    if (a === null && b === null) {
      if (mvp.mvp_player_id !== null || mvp.mvp_stats.length) throw new Error(`Manche ${n} : saisis le score avant le MVP.`);
      continue;
    }
    if (a === null || b === null) throw new Error(`Manche ${n} : il manque un des deux scores.`);
    if (a < 0 || b < 0) throw new Error(`Manche ${n} : score négatif.`);
    if (a === b) throw new Error(`Manche ${n} : pas de match nul au basket.`);
    // La colonne n'est écrite que si un forfait existait (base pas encore migrée sinon).
    const hadForfeit = fd.get(`had_forfeit_${n}`) !== null;
    games.push({ game_no: n, score_a: a, score_b: b, ...mvp, ...(hadForfeit ? { forfeit_promo: null } : {}) });
  }
  return games;
}

/** MVP d'une manche (mvp_1) et ses stats (stat_1_1 / val_1_1 …), 3 au plus, sans doublon. */
function mvpFrom(fd: FormData, n: number) {
  const mvp_player_id = int(fd, `mvp_${n}`);
  const mvp_stats: MatchStat[] = [];
  for (let k = 1; k <= MAX_MATCH_STATS; k++) {
    const stat = text(fd, `stat_${n}_${k}`);
    const value = int(fd, `val_${n}_${k}`);
    if (!stat && value === null) continue;
    if (!stat || !(stat in MATCH_STATS)) throw new Error(`Manche ${n} : choisis la stat n°${k}.`);
    if (value === null || value < 0) throw new Error(`Manche ${n} : valeur manquante pour ${MATCH_STATS[stat as MatchStatKey].label}.`);
    if (mvp_stats.some((x) => x.stat === stat)) throw new Error(`Manche ${n} : ${MATCH_STATS[stat as MatchStatKey].label} est saisie deux fois.`);
    mvp_stats.push({ stat: stat as MatchStatKey, value });
  }
  if (mvp_stats.length && mvp_player_id === null) throw new Error(`Manche ${n} : choisis le MVP de ces stats.`);
  return { mvp_player_id, mvp_stats };
}

export async function saveSeries(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const id = int(fd, "id");
    const promo_a = int(fd, "promo_a");
    const promo_b = int(fd, "promo_b");
    const round = text(fd, "round");
    // La finale se joue le jour des finales multisports : toujours un match sec.
    const best_of = round === "finale" ? 1 : (int(fd, "best_of") ?? 1);
    const edition_year = int(fd, "edition_year");
    const need = Math.ceil(best_of / 2);

    if (!promo_a || !promo_b || promo_a === promo_b) throw new Error("Choisis deux promos différentes.");

    const games = gamesFrom(fd, best_of, promo_a, promo_b);
    const mvpIds = [...new Set(games.map((g) => g.mvp_player_id).filter((x): x is number => x !== null))];
    if (mvpIds.length) {
      const rows = check<{ id: number; promo: number }[]>(await db.from("players").select("id, promo").in("id", mvpIds));
      if (rows.length !== mvpIds.length || rows.some((r) => r.promo !== promo_a && r.promo !== promo_b))
        throw new Error("Le MVP doit jouer dans une des deux équipes du match.");
    }
    let winner: number | null;
    let wins_a: number | null;
    let wins_b: number | null;

    if (games.length > 0) {
      // Le résultat se déduit des manches.
      wins_a = 0;
      wins_b = 0;
      for (const g of games) {
        if (wins_a >= need || wins_b >= need) throw new Error("Une manche est saisie après la fin de la série.");
        if (g.score_a > g.score_b) wins_a++;
        else wins_b++;
      }
      winner = wins_a >= need ? promo_a : wins_b >= need ? promo_b : null;
    } else {
      // Pas de score connu (archives) : vainqueur et manches saisis à la main.
      const side = text(fd, "winner_side");
      winner = side === "a" ? promo_a : side === "b" ? promo_b : null;
      wins_a = int(fd, "wins_a");
      wins_b = int(fd, "wins_b");
      if (wins_a !== null && wins_b !== null) {
        if (Math.max(wins_a, wins_b) > need) throw new Error(`Au meilleur des ${best_of}, on gagne au plus ${need} manches.`);
        if (winner !== null && (winner === promo_a ? wins_a <= wins_b : wins_b <= wins_a))
          throw new Error("Les manches ne correspondent pas au vainqueur choisi.");
      }
    }

    const row: Record<string, unknown> = { edition_year, round, promo_a, promo_b, winner, wins_a, wins_b, best_of, match_date: text(fd, "match_date") };
    // L'heure n'est écrite que si on la donne ou l'efface : sans la migration 0014, le reste s'enregistre quand même.
    const match_time = text(fd, "match_time");
    if (match_time || fd.get("had_time")) row.match_time = match_time;
    let seriesId = id;
    if (id) check(await db.from("series").update(row).eq("id", id));
    else seriesId = check<{ id: number }>(await db.from("series").insert(row).select("id").single()).id;

    // Seules les manches qui changent sont écrites (le journal reste lisible).
    if (games.length) {
      check(
        await db
          .from("games")
          .upsert(games.map((g) => ({ ...g, series_id: seriesId })), { onConflict: "series_id,game_no" }),
      );
    }
    let stale = db.from("games").delete().eq("series_id", seriesId);
    if (games.length) stale = stale.not("game_no", "in", `(${games.map((g) => g.game_no).join(",")})`);
    check(await stale);

    // Une finale décidée clôt l'édition.
    if (round === "finale" && winner !== null) {
      check(await db.from("editions").update({ status: "terminee" }).eq("start_year", edition_year));
      return "Finale enregistrée : l'édition est terminée et l'accueil affiche le champion.";
    }
    if (winner === null && games.length > 0) return `Enregistré : ${wins_a}-${wins_b}, série en cours.`;
    const next = edition_year && (round === "poule" || round === "demi") ? await advanceEdition(db, edition_year) : null;
    return next ? `Match enregistré. ${next}` : "Match enregistré.";
  });
}

export async function deleteSeries(fd: FormData) {
  const db = await adminDb();
  check(await db.from("series").delete().eq("id", int(fd, "id")));
  publish();
}

// ---------- saison : équipes, poule, phase finale ----------

export async function saveTeams(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const chosen = fd.getAll("promo").map((v) => Number(v)).filter(Number.isFinite);
    await syncPromos(db, "edition_teams", year, chosen);
    return `${chosen.length} équipe${chosen.length > 1 ? "s" : ""} inscrite${chosen.length > 1 ? "s" : ""}.`;
  });
}

/** Demi-finalistes connus sans le détail de la série (archives). */
export async function saveSemifinalists(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const chosen = fd.getAll("semi").map((v) => Number(v)).filter(Number.isFinite);
    await syncPromos(db, "semifinalists", year, chosen);
    return "Demi-finalistes enregistrés.";
  });
}

type Db = Awaited<ReturnType<typeof supabaseServer>>;

async function editionTeams(db: Db, year: number) {
  return check<{ promo: number }[]>(await db.from("edition_teams").select("promo").eq("edition_year", year))
    .map((t) => t.promo)
    .sort((a, b) => a - b);
}

/** Insère les matchs de poule manquants et renvoie leur nombre (0 si moins de deux équipes). */
async function insertPoule(db: Db, year: number) {
  const teams = await editionTeams(db, year);
  if (teams.length < 2) return 0;
  const existing = check<{ promo_a: number; promo_b: number }[]>(
    await db.from("series").select("promo_a, promo_b").eq("edition_year", year).eq("round", "poule"),
  );
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const done = new Set(existing.map((s) => key(s.promo_a, s.promo_b)));
  const rows = [];
  for (let i = 0; i < teams.length; i++)
    for (let j = i + 1; j < teams.length; j++)
      if (!done.has(key(teams[i], teams[j])))
        rows.push({ edition_year: year, round: "poule", promo_a: teams[i], promo_b: teams[j], best_of: 1 });
  if (rows.length) check(await db.from("series").insert(rows));
  return rows.length;
}

/**
 * Phase finale automatique, appelée après chaque match de poule ou de demie enregistré :
 * - poule complète (tous les matchs joués, 4 équipes au moins) et pas encore de demies : 1er–4e et 2e–3e ;
 * - deux demies gagnées et pas encore de finale : finale en match sec.
 * Renvoie une phrase pour le message de confirmation, ou null si rien n'a été créé.
 */
async function advanceEdition(db: Db, year: number): Promise<string | null> {
  type Row = { id: number; round: string; promo_a: number; promo_b: number; winner: number | null };
  const series = check<Row[]>(
    await db.from("series").select("id, round, promo_a, promo_b, winner").eq("edition_year", year).order("id"),
  );
  const semis = series.filter((s) => s.round === "demi");

  if (semis.length === 0) {
    const teams = await editionTeams(db, year);
    const poule = series.filter((s) => s.round === "poule");
    const n = teams.length;
    if (n < 4 || poule.length < (n * (n - 1)) / 2 || poule.some((s) => s.winner === null)) return null;
    // select("*") : la colonne forfeit_promo peut manquer si la migration n'est pas passée.
    const games = check<{ series_id: number; game_no: number; score_a: number; score_b: number; forfeit_promo?: number | null }[]>(
      await db.from("games").select("*").in("series_id", poule.map((s) => s.id)),
    );
    const first = new Map(games.filter((g) => g.game_no === 1).map((g) => [g.series_id, g]));
    const ranked = rankPoule(
      teams,
      poule.map((s) => {
        const g = first.get(s.id);
        return {
          a: s.promo_a,
          b: s.promo_b,
          winner: s.winner,
          scoreA: g?.score_a ?? null,
          scoreB: g?.score_b ?? null,
          forfeit: g?.forfeit_promo ?? null,
        };
      }),
    );
    const [s1, s2, s3, s4] = ranked.slice(0, 4).map((r) => r.team);
    check(
      await db.from("series").insert([
        { edition_year: year, round: "demi", promo_a: s1, promo_b: s4, best_of: 3 },
        { edition_year: year, round: "demi", promo_a: s2, promo_b: s3, best_of: 3 },
      ]),
    );
    return `Poule terminée : demi-finales créées (IT${s1} – IT${s4}, IT${s2} – IT${s3}).`;
  }

  const winners = semis.map((s) => s.winner).filter((w): w is number => w !== null);
  if (semis.length === 2 && winners.length === 2 && !series.some((s) => s.round === "finale")) {
    check(await db.from("series").insert({ edition_year: year, round: "finale", promo_a: winners[0], promo_b: winners[1], best_of: 1 }));
    return `Demies terminées : finale créée (IT${winners[0]} – IT${winners[1]}).`;
  }
  return null;
}

/** Crée les matchs de poule manquants : chaque équipe inscrite contre chacune des autres. */
export async function generatePoule(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    if ((await editionTeams(db, year)).length < 2) throw new Error("Inscris au moins deux équipes.");
    const created = await insertPoule(db, year);
    if (created === 0) return "Tous les matchs de poule existent déjà.";
    return `${created} match${created > 1 ? "s" : ""} de poule créé${created > 1 ? "s" : ""}.`;
  });
}

/** Demies au meilleur des 3 : 1er contre 4e, 2e contre 3e (classement passé par le formulaire). */
export async function createSemis(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const seeds = [1, 2, 3, 4].map((n) => int(fd, `seed_${n}`));
    if (seeds.some((s) => s === null) || new Set(seeds).size !== 4) throw new Error("Il faut 4 équipes différentes.");
    const [s1, s2, s3, s4] = seeds as number[];
    const already = check<unknown[]>(await db.from("series").select("id").eq("edition_year", year).eq("round", "demi"));
    if (already.length) throw new Error("Les demies existent déjà.");
    check(
      await db.from("series").insert([
        { edition_year: year, round: "demi", promo_a: s1, promo_b: s4, best_of: 3 },
        { edition_year: year, round: "demi", promo_a: s2, promo_b: s3, best_of: 3 },
      ]),
    );
    return "Demi-finales créées.";
  });
}

/** Finale en match sec entre les vainqueurs des demies. */
export async function createFinal(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const semis = check<{ winner: number | null }[]>(
      await db.from("series").select("winner").eq("edition_year", year).eq("round", "demi").order("id"),
    );
    const winners = semis.map((s) => s.winner).filter((w): w is number => w !== null);
    if (winners.length !== 2) throw new Error("Les deux demies doivent être terminées.");
    const already = check<unknown[]>(await db.from("series").select("id").eq("edition_year", year).eq("round", "finale"));
    if (already.length) throw new Error("La finale existe déjà.");
    check(await db.from("series").insert({ edition_year: year, round: "finale", promo_a: winners[0], promo_b: winners[1], best_of: 1 }));
    return "Finale créée.";
  });
}

// ---------- promos ----------

export async function savePromo(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const number = int(fd, "number");
    const entry_year = int(fd, "entry_year");
    if (!number || !entry_year) throw new Error("Numéro et année d'entrée obligatoires.");
    const logo = await upload(db, fd.get("logo"), `promos/it${number}`);
    const teamPhoto = await upload(db, fd.get("team_photo"), `equipes/it${number}`);
    const row: Record<string, unknown> = {
      number,
      name: text(fd, "name"),
      entry_year,
      color_primary: text(fd, "color_primary") ?? "#1b2a33",
      color_secondary: text(fd, "color_secondary") ?? "#2aa7c9",
    };
    if (logo) row.logo_url = logo;
    if (fd.get("remove_logo") === "on") row.logo_url = null;
    if (teamPhoto) row.team_photo_url = teamPhoto;
    if (fd.get("remove_team_photo") === "on") row.team_photo_url = null;
    if (fd.get("mode") === "create") {
      const res = await db.from("promos").insert(row);
      if (res.error?.code === "23505") throw new Error(`IT${number} existe déjà.`);
      check(res);
      return `IT${number} créée.`;
    }
    check(await db.from("promos").update(row).eq("number", number));
    return `IT${number} enregistrée.`;
  });
}

// ---------- joueurs ----------

export async function savePlayer(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const id = int(fd, "id");
    const promo = int(fd, "promo");
    const full_name = text(fd, "full_name");
    if (!full_name || !promo) throw new Error("Nom et promo obligatoires.");
    const photo = await upload(db, fd.get("photo"), `joueurs/it${promo}`);
    const row: Record<string, unknown> = {
      full_name,
      promo,
      position: text(fd, "position"),
      is_captain: fd.get("is_captain") === "on",
      is_starter: fd.get("is_starter") === "on",
    };
    if (row.is_starter) {
      let q = db.from("players").select("id", { count: "exact", head: true }).eq("promo", promo).eq("is_starter", true);
      if (id) q = q.neq("id", id);
      const { count, error } = await q;
      if (error) throw new Error(error.message);
      if ((count ?? 0) >= 5) throw new Error("Le 5 de départ est déjà complet : retire d'abord un autre joueur.");
    }
    if (photo) row.photo_url = photo;
    if (fd.get("remove_photo") === "on") row.photo_url = null;
    if (id) check(await db.from("players").update(row).eq("id", id));
    else check(await db.from("players").insert(row));
    return `${full_name} enregistré.`;
  });
}

export async function deletePlayer(fd: FormData) {
  const db = await adminDb();
  check(await db.from("players").delete().eq("id", int(fd, "id")));
  publish();
}

// ---------- distinctions ----------

/**
 * Vérifie une distinction avant de l'enregistrer : type connu, Révélation = joueur de la promo en L1
 * cette saison, MVP de la finale = joueur d'une des deux promos finalistes (si la finale est connue).
 */
async function checkAward(db: Awaited<ReturnType<typeof supabaseServer>>, year: number, type: string, playerId: number) {
  const { isAwardType } = await import("@/lib/awards");
  if (!isAwardType(type)) throw new Error("Distinction inconnue.");
  const player = check<{ promo: number }>(await db.from("players").select("promo").eq("id", playerId).single());
  if (type === "revelation") {
    const promo = check<{ entry_year: number }>(await db.from("promos").select("entry_year").eq("number", player.promo).single());
    if (year !== promo.entry_year) throw new Error("La Révélation récompense un joueur de L1 : sa promo doit être en L1 cette saison.");
  }
  if (type === "mvp_finale") {
    const finals = check<{ promo_a: number; promo_b: number }[]>(
      await db.from("series").select("promo_a, promo_b").eq("edition_year", year).eq("round", "finale"),
    );
    const final = finals[0];
    if (final && player.promo !== final.promo_a && player.promo !== final.promo_b) {
      throw new Error("Le MVP de la finale doit jouer pour l'une des deux promos finalistes.");
    }
  }
}

function awardFields(fd: FormData, type: string) {
  // Points et matchs n'ont de sens que pour le meilleur scoreur.
  if (type !== "top_scorer") return { points: null, games: null };
  return { points: int(fd, "points"), games: int(fd, "games") };
}

function awardError(e: unknown): never {
  const msg = e instanceof Error ? e.message : String(e);
  if (/awards_one_per_type|duplicate key/.test(msg)) {
    throw new Error("Cette distinction est déjà attribuée pour cette édition : modifie-la plutôt que d'en ajouter une deuxième.");
  }
  throw e;
}

export async function addAward(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const type = text(fd, "type") ?? "";
    const player_id = int(fd, "player_id");
    if (!player_id) throw new Error("Choisis un joueur.");
    await checkAward(db, year, type, player_id);
    try {
      check(await db.from("awards").insert({ edition_year: year, type, player_id, ...awardFields(fd, type) }));
    } catch (e) {
      awardError(e);
    }
    return "Distinction ajoutée.";
  });
}

export async function updateAward(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const id = int(fd, "id");
    const year = int(fd, "edition_year")!;
    const type = text(fd, "type") ?? "";
    const player_id = int(fd, "player_id");
    if (!id || !player_id) throw new Error("Choisis un joueur.");
    await checkAward(db, year, type, player_id);
    try {
      check(await db.from("awards").update({ type, player_id, ...awardFields(fd, type) }).eq("id", id));
    } catch (e) {
      awardError(e);
    }
    return "Distinction modifiée.";
  });
}

// ---------- historique ----------

/** Ordre parent → enfant : on recrée les parents avant les enfants, et on supprime dans l'autre sens. */
const TABLE_ORDER = ["promos", "editions", "players", "series", "games", "awards", "edition_teams", "semifinalists"];

/** Annule une ou plusieurs lignes du journal (une action entière). */
export async function restoreEntries(fd: FormData) {
  const db = await adminDb();
  const ids = String(fd.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter(Number.isFinite);
  const rows = check<{ id: number; table_name: string; action: string }[]>(
    await db.from("audit_log").select("id, table_name, action").in("id", ids),
  );
  const rank = (t: string) => TABLE_ORDER.indexOf(t);
  const step = { insert: 0, update: 1, delete: 2 } as Record<string, number>;
  rows.sort(
    (a, b) =>
      step[a.action] - step[b.action] ||
      // Ajouts annulés = suppressions : les enfants d'abord. Suppressions annulées = recréations : les parents d'abord.
      (a.action === "insert" ? rank(b.table_name) - rank(a.table_name) : rank(a.table_name) - rank(b.table_name)) ||
      b.id - a.id,
  );
  for (const r of rows) {
    const { error } = await db.rpc("audit_restore", { log_id: r.id });
    if (error && !/Déjà annulée/.test(error.message)) throw new Error(error.message);
  }
  publish();
}

export async function deleteAward(fd: FormData) {
  const db = await adminDb();
  check(await db.from("awards").delete().eq("id", int(fd, "id")));
  publish();
}

// ---------- All-Star EBL Team ----------

/** Le champ datetime-local est saisi à l'heure d'Abidjan, qui est UTC toute l'année. */
function utc(local: string | null) {
  return local ? new Date(`${local}:00Z`).toISOString() : null;
}

export async function saveAllEblSettings(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const opens = utc(text(fd, "opens_at"));
    const closes = utc(text(fd, "closes_at"));
    if (opens && closes && closes <= opens) throw new Error("La fermeture doit être après l'ouverture.");
    check(
      await db
        .from("editions")
        .update({ allebl_opens_at: opens, allebl_closes_at: closes, allebl_published: fd.get("published") === "on" })
        .eq("start_year", year),
    );
    return "Réglages du vote enregistrés.";
  });
}

export async function saveCandidates(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const year = int(fd, "edition_year")!;
    const wanted = new Set(fd.getAll("cand").map(String)); // « playerId:side »
    const current = check<{ player_id: number; side: string }[]>(
      await db.from("allebl_candidates").select("player_id, side").eq("edition_year", year),
    );
    const have = new Set(current.map((c) => `${c.player_id}:${c.side}`));
    const added = [...wanted].filter((k) => !have.has(k));
    const removed = [...have].filter((k) => !wanted.has(k));
    if (added.length) {
      check(
        await db.from("allebl_candidates").insert(
          added.map((k) => {
            const [player_id, side] = k.split(":");
            return { edition_year: year, player_id: Number(player_id), side };
          }),
        ),
      );
    }
    for (const k of removed) {
      const [player_id, side] = k.split(":");
      check(await db.from("allebl_candidates").delete().eq("edition_year", year).eq("player_id", Number(player_id)).eq("side", side));
    }
    const ext = [...wanted].filter((k) => k.endsWith(":ext")).length;
    const intr = [...wanted].filter((k) => k.endsWith(":int")).length;
    const warn = ext < 3 || intr < 2 ? " Attention : il faut au moins 3 extérieurs et 2 intérieurs." : "";
    return `${ext} extérieurs, ${intr} intérieurs.${warn}`;
  });
}

/** Crée (ou remplace) le lien secret du capitaine d'une promo. L'ancien lien cesse de marcher. */
export async function newCaptainLink(fd: FormData) {
  const db = await adminDb();
  const year = int(fd, "edition_year")!;
  const promo = int(fd, "promo")!;
  const { randomBytes } = await import("node:crypto");
  check(await db.from("allebl_captain_links").delete().eq("edition_year", year).eq("promo", promo));
  check(await db.from("allebl_captain_links").insert({ code: randomBytes(9).toString("base64url"), edition_year: year, promo }));
  publish();
}

/** Annule (ou rétablit) les bulletins du public venant d'une même empreinte réseau. */
export async function voidBallots(fd: FormData) {
  const db = await adminDb();
  const year = int(fd, "edition_year")!;
  const ip = text(fd, "ip_hash");
  const voided = fd.get("voided") === "true";
  let q = db.from("allebl_votes").update({ voided }).eq("edition_year", year);
  q = ip ? q.eq("ip_hash", ip) : q.is("ip_hash", null);
  check(await q);
  publish();
}

/** Efface tous les votes d'une édition (après les tests) et rend leurs liens aux capitaines. */
export async function resetVotes(fd: FormData) {
  const db = await adminDb();
  const year = int(fd, "edition_year")!;
  check(await db.from("allebl_votes").delete().eq("edition_year", year));
  check(await db.from("allebl_captain_votes").delete().eq("edition_year", year));
  check(await db.from("allebl_captain_links").update({ used_at: null }).eq("edition_year", year));
  publish();
}

// ---------- Hall of Fame ----------

/** Intronise un joueur (critère joueur) ou une promo (critère promo). */
export async function induct(_: FormState, fd: FormData) {
  return run(async () => {
    const db = await adminDb();
    const criterion = text(fd, "criterion") ?? "";
    const year = int(fd, "induction_year");
    if (!year || year < 2019) throw new Error("Année d'intronisation invalide.");
    const citation = text(fd, "citation");
    if (citation && citation.length > 280) throw new Error("Phrase d'hommage trop longue (280 caractères max).");

    let row: { player_id: number | null; promo: number | null };
    if (isPlayerCriterion(criterion)) {
      const player_id = int(fd, "player_id");
      if (!player_id) throw new Error("Choisis le joueur.");
      row = { player_id, promo: null };
    } else if (isPromoCriterion(criterion)) {
      const promo = int(fd, "promo");
      if (!promo) throw new Error("Choisis la promo.");
      row = { player_id: null, promo };
    } else {
      throw new Error("Critère inconnu.");
    }

    let q = db.from("hall_of_fame").select("id", { count: "exact", head: true }).eq("criterion", criterion);
    q = row.player_id ? q.eq("player_id", row.player_id) : q.eq("promo", row.promo!);
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    if ((count ?? 0) > 0) throw new Error("Déjà intronisé pour ce critère.");

    check(await db.from("hall_of_fame").insert({ ...row, criterion, induction_year: year, citation }));
    return `Intronisation enregistrée (${CRITERION_LABEL[criterion]}).`;
  });
}

export async function deleteHallEntry(fd: FormData) {
  const db = await adminDb();
  check(await db.from("hall_of_fame").delete().eq("id", int(fd, "id")));
  publish();
}
