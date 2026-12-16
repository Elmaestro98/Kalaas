import Link from "next/link";
import { Archive, BookOpen, Plus, RotateCcw, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";
import { CYCLES, ORDRE_CYCLES } from "@/lib/lmd";
import CourseCard from "./course-card";
import SessionsList, { type LigneSession } from "./sessions-list";
import ConfirmAction from "@/components/ui/confirm-action";
import { formatDate } from "@/lib/format";
import { restaurerFormation, supprimerFormation } from "./actions";
import { restaurerSession, supprimerSession } from "./sessions/actions";

export default async function CoursesPage() {
  const { db, membre } = await exigerRole(...PEDAGOGIE);
  // Catalogue, tarifs et sessions : direction uniquement (le conseiller pédagogique consulte)
  const estDirecteur = membre.role === "DIRECTEUR";

  const [formations, sessions, formationsArchivees, sessionsArchivees] = await Promise.all([
    db.formation.findMany({
      where: { active: true },
      orderBy: [{ filiere: "asc" }, { niveau: "asc" }, { intitule: "asc" }],
      include: { _count: { select: { sessions: true, matieres: { where: { active: true } } } } },
    }),
    db.session.findMany({
      where: { archiveLe: null },
      orderBy: { dateDebut: "desc" },
      include: {
        formation: { select: { intitule: true } },
        anneeAcademique: { select: { libelle: true } },
        formateur: { include: { utilisateur: { select: { nom: true } } } },
        _count: { select: { inscriptions: { where: { statut: "ACTIVE" } } } },
      },
    }),
    db.formation.findMany({
      where: { active: false },
      orderBy: { intitule: "asc" },
      select: { id: true, intitule: true, updatedAt: true },
    }),
    db.session.findMany({
      where: { archiveLe: { not: null } },
      orderBy: { archiveLe: "desc" },
      select: { id: true, nom: true, archiveLe: true, formation: { select: { intitule: true } } },
    }),
  ]);

  const lignesSessions: LigneSession[] = sessions.map((s) => ({
    id: s.id,
    exportHref: `/courses/sessions/${encodeURIComponent(s.id)}/students/export`,
    editHref: `/courses/sessions/${encodeURIComponent(s.id)}/edit`,
    nom: s.nom,
    formation: s.formation.intitule,
    annee: s.anneeAcademique?.libelle ?? null,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
    horaires: s.horaires,
    formateur: s.formateur?.utilisateur.nom ?? null,
    inscrits: s._count.inscriptions,
    capacite: s.capacite,
  }));

  // Catalogue regroupé par cycle : Licence, Master, Doctorat, puis formations courtes
  const groupes = ORDRE_CYCLES.map((cycle) => ({
    cycle,
    formations: formations.filter((f) => f.cycle === cycle),
  })).filter((g) => g.formations.length > 0);
  const afficherTitres = groupes.length > 1;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <h1 className="text-2xl font-semibold lg:text-3xl">Formations</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {formations.length} formation{formations.length > 1 ? "s" : ""} ·{" "}
            {sessions.length} session{sessions.length > 1 ? "s" : ""}
          </p>
        </div>
        {estDirecteur && formations.length > 0 && (
          <div className="flex flex-wrap gap-3">
            <Link
              href="/courses/sessions/new"
              className="flex h-11 items-center gap-2 rounded-md border border-border bg-surface-200 px-5 font-medium text-ink hover:bg-surface-100"
            >
              <Plus size={18} aria-hidden="true" />
              Nouvelle session
            </Link>
            <Link
              href="/courses/new"
              className="flex h-11 items-center gap-2 rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
            >
              <Plus size={18} aria-hidden="true" />
              Nouvelle formation
            </Link>
          </div>
        )}
      </div>

      {formations.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-lg border border-dashed border-border bg-surface-200 px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-gold-100 text-gold-700">
            <BookOpen size={22} aria-hidden="true" />
          </span>
          <p className="mt-4 font-semibold">Aucune formation pour l&apos;instant</p>
          <p className="mt-1 max-w-sm text-sm text-ink-muted">
            Créez une formation courte, ou les niveaux de vos Licences et Masters : leur tarif servira à
            générer l&apos;échéancier de chaque apprenant.
          </p>
          {estDirecteur && (
          <Link
            href="/courses/new"
            className="mt-6 flex h-11 items-center gap-2 rounded-md bg-action px-5 font-medium text-on-action hover:bg-action-hover"
          >
            <Plus size={18} aria-hidden="true" />
            Créer une formation
          </Link>
          )}
        </div>
      ) : (
        groupes.map((groupe) => (
          <section key={groupe.cycle} className="mt-6">
            {afficherTitres && (
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-ink-muted">
                {groupe.cycle === "FORMATION_COURTE" ? "Formations courtes" : CYCLES[groupe.cycle].label}
                <span className="ml-2 font-normal normal-case tracking-normal">
                  · {groupe.formations.length}
                </span>
              </h2>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupe.formations.map((formation) => (
                <CourseCard
                  modifiable={estDirecteur}
                  key={formation.id}
                  id={formation.id}
                  intitule={formation.intitule}
                  cycle={formation.cycle}
                  niveau={formation.niveau}
                  dureeMois={formation.dureeMois}
                  fraisInscription={formation.fraisInscription}
                  prixTotal={formation.prixTotal}
                  nbMensualites={formation.nbMensualites}
                  nbSessions={formation._count.sessions}
                  nbMatieres={formation._count.matieres}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {formations.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">Sessions</h2>
          <SessionsList sessions={lignesSessions} modifiable={estDirecteur} />
        </section>
      )}

      {estDirecteur && (formationsArchivees.length > 0 || sessionsArchivees.length > 0) && (
        <details className="mt-10 rounded-lg border border-border bg-surface-200 p-5">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold">
            <Archive size={18} aria-hidden="true" />
            Archives · {formationsArchivees.length + sessionsArchivees.length}
          </summary>
          <p className="mt-2 text-sm text-ink-muted">
            Éléments masqués parce qu&apos;ils ont un historique. Rien n&apos;a été effacé : vous pouvez les restaurer.
          </p>
          <ul className="mt-4 divide-y divide-border">
            {formationsArchivees.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-48 flex-1">
                  <p className="font-medium">
                    <Link href={`/courses/${f.id}`} className="text-ink hover:underline">
                      {f.intitule}
                    </Link>
                  </p>
                  <p className="text-xs text-ink-muted">Formation · archivée le {formatDate(f.updatedAt)}</p>
                </div>
                <ConfirmAction
                  action={restaurerFormation}
                  champs={{ id: f.id }}
                  label="Restaurer"
                  icone={<RotateCcw size={16} aria-hidden="true" />}
                  message={`Restaurer « ${f.intitule} » dans le catalogue ?`}
                  labelConfirmer="Oui, restaurer"
                  ton="neutre"
                  taille="petite"
                />
                <ConfirmAction
                  action={supprimerFormation}
                  champs={{ id: f.id }}
                  label="Supprimer"
                  icone={<Trash2 size={16} aria-hidden="true" />}
                  message={`Supprimer définitivement « ${f.intitule} » et tout son historique (sessions, inscriptions, paiements, notes) ? Les soldes et la caisse seront recalculés. Impossible à annuler.`}
                  labelConfirmer="Oui, tout supprimer"
                  taille="petite"
                />
              </li>
            ))}
            {sessionsArchivees.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-48 flex-1">
                  <p className="font-medium">{s.nom}</p>
                  <p className="text-xs text-ink-muted">
                    Session · {s.formation.intitule} · archivée le {formatDate(s.archiveLe!)}
                  </p>
                </div>
                <ConfirmAction
                  action={restaurerSession}
                  champs={{ id: s.id }}
                  label="Restaurer"
                  icone={<RotateCcw size={16} aria-hidden="true" />}
                  message={`Restaurer « ${s.nom} » ?`}
                  labelConfirmer="Oui, restaurer"
                  ton="neutre"
                  taille="petite"
                />
                <ConfirmAction
                  action={supprimerSession}
                  champs={{ id: s.id }}
                  label="Supprimer"
                  icone={<Trash2 size={16} aria-hidden="true" />}
                  message={`Supprimer définitivement « ${s.nom} » et tout son historique (inscriptions, paiements, notes) ? Les soldes et la caisse seront recalculés. Impossible à annuler.`}
                  labelConfirmer="Oui, tout supprimer"
                  taille="petite"
                />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
