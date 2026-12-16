import Link from "next/link";
import { AlertTriangle, FolderKanban, Plus } from "lucide-react";
import type { StatutProjet } from "@prisma/client";
import { exigerRole } from "@/lib/tenant";
import { PROJETS } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate, formatFcfa, formatNombre } from "@/lib/format";
import { STATUT_PROJET, depenseTotale, depensesParProjet, enRetard } from "@/lib/projets";
import Badge from "@/components/ui/badge";

const FILTRES: { valeur: string; label: string }[] = [
  { valeur: "", label: "En cours et à lancer" },
  { valeur: "EN_PAUSE", label: "En pause" },
  { valeur: "TERMINE", label: "Terminés" },
  { valeur: "tous", label: "Tous" },
];

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { db } = await exigerRole(...PROJETS);
  const { statut = "" } = await searchParams;
  const aujourdhui = dateDuJour();
  const dans7j = new Date(aujourdhui.getTime() + 7 * 86_400_000);

  const filtre: StatutProjet[] =
    statut === "tous"
      ? ["A_LANCER", "EN_COURS", "EN_PAUSE", "TERMINE"]
      : statut === "EN_PAUSE" || statut === "TERMINE"
        ? [statut]
        : ["A_LANCER", "EN_COURS"];

  const [projets, tous, tachesSemaine] = await Promise.all([
    db.projet.findMany({
      where: { statut: { in: filtre } },
      orderBy: [{ fin: "asc" }, { createdAt: "desc" }],
      include: {
        responsable: { select: { utilisateur: { select: { nom: true } } } },
        _count: { select: { taches: true } },
        taches: { where: { faite: true }, select: { id: true } },
      },
    }),
    db.projet.findMany({ select: { id: true, statut: true, fin: true, budgetPrevu: true, budgetDepense: true } }),
    db.tacheProjet.findMany({
      where: { faite: false, echeance: { lte: dans7j }, projet: { statut: { not: "TERMINE" } } },
      orderBy: { echeance: "asc" },
      take: 8,
      select: {
        id: true,
        intitule: true,
        echeance: true,
        projet: { select: { id: true, titre: true } },
        responsable: { select: { utilisateur: { select: { nom: true } } } },
      },
    }),
  ]);

  // Budget dépensé = saisie manuelle (hors Kalaas) + dépenses rattachées au projet
  const rattachees = await depensesParProjet(db);
  const actifs = tous.filter((p) => p.statut === "EN_COURS" || p.statut === "A_LANCER");
  const retards = tous.filter((p) => enRetard(p, aujourdhui)).length;
  const budgetPrevu = actifs.reduce((s, p) => s + p.budgetPrevu, 0);
  const budgetDepense = actifs.reduce((s, p) => s + depenseTotale(p, rattachees), 0);
  const consomme = budgetPrevu > 0 ? Math.round((budgetDepense / budgetPrevu) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <h1 className="text-2xl font-semibold lg:text-3xl">Projets</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Les projets de l&apos;établissement : nouvelles filières, partenariats, travaux, événements…
          </p>
        </div>
        <Link
          href="/projects/new"
          className="flex h-11 items-center gap-2 rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
        >
          <Plus size={18} aria-hidden="true" />
          Nouveau projet
        </Link>
      </div>

      {/* Chiffres clés */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg bg-navy-900 p-5 text-white">
          <p className="text-sm text-white/70">Projets actifs</p>
          <p className="mt-1 text-3xl font-bold text-gold-500 tabular-nums">{actifs.length}</p>
          <p className="mt-1 text-xs text-white/70">
            {tous.filter((p) => p.statut === "EN_COURS").length} en cours · {tous.filter((p) => p.statut === "A_LANCER").length} à lancer
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">En retard</p>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${retards > 0 ? "text-danger" : ""}`}>{retards}</p>
          <p className="mt-1 text-xs text-ink-muted">date de fin dépassée, non terminés</p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Budget des projets actifs</p>
          <p className="mt-1 text-xl font-bold whitespace-nowrap tabular-nums">{formatFcfa(budgetPrevu)}</p>
          <p className="mt-1 text-xs text-ink-muted">{formatFcfa(budgetDepense)} dépensés</p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Budget consommé</p>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${consomme > 100 ? "text-danger" : ""}`}>{consomme} %</p>
          <div className="mt-2 h-1.5 rounded-full bg-surface-100" aria-hidden="true">
            <div
              className={`h-1.5 rounded-full ${consomme > 100 ? "bg-danger" : "bg-gold-500"}`}
              style={{ width: `${Math.min(100, consomme)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        {/* Liste des projets */}
        <section>
          <nav aria-label="Filtrer les projets" className="flex flex-wrap gap-2">
            {FILTRES.map((f) => (
              <Link
                key={f.valeur}
                href={f.valeur ? `/projects?statut=${f.valeur}` : "/projects"}
                aria-current={statut === f.valeur ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${
                  statut === f.valeur ? "border-navy-900 bg-navy-900 font-medium text-white" : "border-border text-ink-muted hover:text-ink"
                }`}
              >
                {f.label}
              </Link>
            ))}
          </nav>

          {projets.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-lg border border-dashed border-border bg-surface-200 px-6 py-12 text-center">
              <FolderKanban size={28} className="text-gold-700" aria-hidden="true" />
              <p className="mt-3 font-semibold">Aucun projet ici</p>
              <p className="mt-1 max-w-sm text-sm text-ink-muted">
                Créez un projet pour suivre son avancement, son budget et ses tâches.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {projets.map((p) => {
                const retard = enRetard(p, aujourdhui);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      className="block rounded-lg border border-border bg-surface-200 p-4 shadow-[var(--shadow-card)] hover:border-gold-500"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{p.titre}</span>
                        <Badge ton={STATUT_PROJET[p.statut].ton}>{STATUT_PROJET[p.statut].label}</Badge>
                        {retard && <Badge ton="danger">En retard</Badge>}
                        <span className="ml-auto text-sm font-semibold tabular-nums">{p.avancement} %</span>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-surface-100" aria-hidden="true">
                        <div className="h-1.5 rounded-full bg-gold-500" style={{ width: `${p.avancement}%` }} />
                      </div>
                      <p className="mt-2 text-xs text-ink-muted">
                        {p.responsable ? p.responsable.utilisateur.nom : "Sans responsable"}
                        {p.fin && ` · fin ${formatDate(p.fin)}`} · {p.taches.length}/{p._count.taches} tâche
                        {p._count.taches > 1 ? "s" : ""} faite{p.taches.length > 1 ? "s" : ""}
                        {p.budgetPrevu > 0 && ` · budget ${formatNombre(depenseTotale(p, rattachees))} / ${formatFcfa(p.budgetPrevu)}`}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Tâches de la semaine */}
        <aside className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
          <h2 className="font-semibold">Tâches de la semaine</h2>
          <p className="mt-0.5 text-xs text-ink-muted">À faire d&apos;ici 7 jours, ou déjà en retard</p>
          {tachesSemaine.length === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">Rien d&apos;urgent cette semaine.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border text-sm">
              {tachesSemaine.map((t) => {
                const retard = t.echeance && t.echeance < aujourdhui;
                return (
                  <li key={t.id} className="py-2.5">
                    <Link href={`/projects/${t.projet.id}`} className="font-medium text-ink hover:underline">
                      {t.intitule}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
                      {retard && <AlertTriangle size={12} className="text-danger" aria-hidden="true" />}
                      <span className={retard ? "text-danger" : ""}>{t.echeance ? formatDate(t.echeance) : ""}</span>
                      · {t.projet.titre}
                      {t.responsable && ` · ${t.responsable.utilisateur.nom}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
