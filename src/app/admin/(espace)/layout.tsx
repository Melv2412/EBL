import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/supabase-server";
import { getLeagueData } from "@/lib/data";
import { buildLeague, currentSeasonYear } from "@/lib/league";
import { AdminSidebar } from "../admin-sidebar";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/connexion");

  // Raccourci « Saison » du menu : l'édition de l'année en cours, sinon la dernière en cours.
  const league = buildLeague(await getLeagueData());
  const current = league.edition(currentSeasonYear()) ?? league.editions.find((e) => e.status === "en_cours") ?? null;

  return (
    <div className="md:flex" data-admin-space>
      <AdminSidebar
        username={admin.user_metadata.username ?? admin.email ?? "admin"}
        season={current ? { year: current.start_year, label: current.label } : null}
      />
      <div className="mx-auto w-full min-w-0 max-w-4xl px-4 py-6">{children}</div>
    </div>
  );
}
