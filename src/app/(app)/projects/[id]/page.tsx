import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckSquare, Pencil, Square, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PROJETS } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate, formatFcfa } from "@/lib/format";
import { STATUT_PROJET, enRetard, membresResponsables } from "@/lib/projets";
import Badge from "@/components/ui/badge";
import { basculerTache, supprimerTache } from "../actions";
import TaskForm from "./task-form";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await exigerRole(...PROJETS);
  const { id } = await params;
  const [projet, membres] = await Promise.all([
    db.projet.findFirst({
      where: { id },
      include: {
        responsable: { select: { utilisateur: { select: { nom: true } } } },
        taches: {
          orderBy: [{ faite: "asc" }, { echeance: "asc" }, { createdAt: "asc" }],
          include: { responsable: { select: { utilisateur: { select: { nom: true } } } } },
        },
        // Dépenses imputées au projet (validées et non annulées)
        depenses: {
          where: { annuleeLe: null, statutValidation: "VALIDEE" },
          orderBy: { date: "desc" },
          select: {
            id: true,
            date: true,
            description: true,
            montant: true,
            saisiePar: { select: { utilisateur: { select: { nom: true } } } },
          },
        },
      },
    }),
    membresResponsables(db),
  ]);
  if (!projet) {
    notFound();
  }

  const aujourdhui = dateDuJour();
  const retard = enRetard(projet, aujourdhui);
  const faites = projet.taches.filter((t) => t.faite).length;
  // Budget dépensé = dépenses hors Kalaas (saisies à la main) + dépenses enregistrées et rattachées
  const rattache = projet.depenses.reduce((s, d) => s + d.montant, 0);
  const depense = projet.budgetDepense + rattache;
  const reste = projet.budgetPrevu - depense;
  const consomme = projet.budgetPrevu > 0 ? Math.round((depense / projet.budgetPrevu) * 100) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        Projets
      </Link>

      <div className="mt-3 flex flex-wrap items-start gap-4">
        <div className="min-w-56 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold lg:text-3xl">{projet.titre}</h1>
            <Badge ton={STATUT_PROJET[projet.statut].ton}>{STATUT_PROJET[projet.statut].label}</Badge>
            {retard && <Badge ton="danger">En retard</Badge>}
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {projet.responsable ? `Responsable : ${projet.responsable.utilisateur.nom}` : "Sans responsable"}
            {projet.debut && ` · début ${formatDate(projet.debut)}`}
            {projet.fin && ` · fin prévue ${formatDate(projet.fin)}`}
          </p>
        </div>
        <Link
          href={`/projects/${projet.id}/edit`}
          className="flex h-11 items-center gap-2 rounded-md border border-border bg-surface-200 px-4 font-medium text-ink hover:bg-surface-100"
        >
          <Pencil size={18} aria-hidden="true" />
          Modifier
        </Link>
      </div>

      {projet.objectif && (
        <p className="mt-4 rounded-lg border border-border bg-surface-200 p-4 text-sm leading-relaxed whitespace-pre-line">
          {projet.objectif}
        </p>
      )}

      {/* Avancement et budget */}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Avancement</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{projet.avancement} %</p>
          <div className="mt-2 h-1.5 rounded-full bg-surface-100" aria-hidden="true">
            <div className="h-1.5 rounded-full bg-gold-500" style={{ width: `${projet.avancement}%` }} />
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Tâches</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">
            {faites}/{projet.taches.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">faites</p>
        </div>
        <div className="rounded-lg border border-border bg-surface-200 p-5">
          <p className="text-sm text-ink-muted">Budget</p>
          <p className="mt-1 text-lg font-bold whitespace-nowrap tabular-nums">
            {formatFcfa(depense)} <span className="text-sm font-normal text-ink-muted">/ {formatFcfa(projet.budgetPrevu)}</span>
          </p>
          <p className={`mt-1 text-xs ${reste < 0 ? "text-danger" : "text-ink-muted"}`}>
            {projet.budgetPrevu === 0
              ? "Aucun budget prévu"
              : reste < 0
                ? `Dépassement de ${formatFcfa(-reste)} (${consomme} %)`
                : `Reste ${formatFcfa(reste)} (${consomme} % consommé)`}
          </p>
        </div>
      </div>

      {/* Dépenses rattachées */}
      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
        <h2 className="font-semibold">Dépenses du projet</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Dépenses enregistrées dans Kalaas et imputées à ce projet : {formatFcfa(rattache)}
          {projet.budgetDepense > 0 && ` · hors Kalaas : ${formatFcfa(projet.budgetDepense)}`}
        </p>
        {projet.depenses.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">
            Aucune dépense rattachée. Lors de la saisie d&apos;une dépense, choisissez ce projet dans le champ « Projet ».
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {projet.depenses.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="w-24 text-ink-muted tabular-nums">{formatDate(d.date)}</span>
                <span className="min-w-40 flex-1">{d.description}</span>
                <span className="text-xs text-ink-muted">{d.saisiePar.utilisateur.nom}</span>
                <span className="w-28 text-right font-semibold tabular-nums">{formatFcfa(d.montant)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Tâches */}
      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
        <h2 className="font-semibold">Tâches</h2>
        <div className="mt-3">
          <TaskForm projetId={projet.id} membres={membres} />
        </div>
        {projet.taches.length === 0 ? (
          <p className="mt-4 text-sm text-ink-muted">Aucune tâche : découpez le projet en étapes concrètes.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {projet.taches.map((t) => {
              const tacheEnRetard = !t.faite && t.echeance && t.echeance < aujourdhui;
              return (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <form action={basculerTache}>
                    <input type="hidden" name="id" value={t.id} />
                    <button
                      type="submit"
                      aria-label={t.faite ? `Marquer « ${t.intitule} » comme à faire` : `Marquer « ${t.intitule} » comme faite`}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-surface-100 hover:text-ink"
                    >
                      {t.faite ? <CheckSquare size={20} className="text-success" aria-hidden="true" /> : <Square size={20} aria-hidden="true" />}
                    </button>
                  </form>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${t.faite ? "text-ink-muted line-through" : "font-medium"}`}>{t.intitule}</p>
                    <p className={`text-xs ${tacheEnRetard ? "text-danger" : "text-ink-muted"}`}>
                      {t.responsable ? t.responsable.utilisateur.nom : "Sans responsable"}
                      {t.echeance && ` · ${tacheEnRetard ? "en retard depuis le" : "pour le"} ${formatDate(t.echeance)}`}
                    </p>
                  </div>
                  <form action={supprimerTache}>
                    <input type="hidden" name="id" value={t.id} />
                    <button
                      type="submit"
                      aria-label={`Supprimer la tâche « ${t.intitule} »`}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
