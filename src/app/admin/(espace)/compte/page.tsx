import Link from "next/link";
import { currentAdmin, supabaseServer } from "@/lib/supabase-server";
import { changePassword, signOut } from "../../actions";
import { ActionForm, inputCls, labelCls } from "../../form";
import { AdminIcon } from "../../admin-icons";

const when = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Abidjan",
});

export default async function AccountPage() {
  const admin = await currentAdmin();
  const name = admin?.user_metadata.username ?? admin?.email ?? "admin";
  const db = await supabaseServer();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  // Le journal peut manquer (migration 0006) : les compteurs restent alors vides.
  const [month, last] = await Promise.all([
    db.from("audit_log").select("id", { count: "exact", head: true }).eq("actor_name", name).gte("at", monthStart.toISOString()),
    db.from("audit_log").select("at").eq("actor_name", name).order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase">Mon compte</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Connecté en tant que <b className="text-ink">{name}</b>.
          </p>
        </div>
        <form action={signOut}>
          <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold hover:border-teal">
            <AdminIcon name="logout" size={18} />
            Se déconnecter
          </button>
        </form>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-4 font-display text-xl font-bold uppercase">Changer mon mot de passe</h2>
          <ActionForm action={changePassword} submit="Changer le mot de passe">
            <label className={labelCls}>
              <span>Mot de passe actuel</span>
              <input name="current" type="password" autoComplete="current-password" required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Nouveau mot de passe (10 caractères minimum)</span>
              <input name="next" type="password" autoComplete="new-password" minLength={10} required className={inputCls} />
            </label>
            <label className={labelCls}>
              <span>Confirmer le nouveau mot de passe</span>
              <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className={inputCls} />
            </label>
          </ActionForm>
        </section>

        <section className="self-start rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-2 font-display text-xl font-bold uppercase">Mon activité</h2>
          <ul className="divide-y divide-line text-sm">
            <li className="flex min-h-11 items-center justify-between gap-3">
              <span>Modifications ce mois-ci</span>
              <b className="tabular-nums">{month.error ? "—" : (month.count ?? 0)}</b>
            </li>
            <li className="flex min-h-11 items-center justify-between gap-3">
              <span>Dernière modification</span>
              <b>{last.data?.at ? when.format(new Date(last.data.at)) : "—"}</b>
            </li>
          </ul>
          <Link
            href={`/admin/historique?admin=${encodeURIComponent(name)}`}
            className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal"
          >
            Voir mes modifications
            <AdminIcon name="chevron" size={16} />
          </Link>
        </section>
      </div>
    </div>
  );
}
