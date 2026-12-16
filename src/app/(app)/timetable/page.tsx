import Link from "next/link";
import { CalendarDays, Download, GraduationCap, Users } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { VIE_SCOLAIRE, estPedagogie } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { dureeTotaleHebdo, JOURS, minutesHebdo, nbSemaines } from "@/lib/emploi-du-temps";
import { chargerEmploiDuTemps, type Vue } from "@/lib/emploi-du-temps-donnees";
import { nomEnseignant } from "@/lib/enseignants";
import AssignmentsPanel, { type LigneAffectation } from "./assignments-panel";
import EntitySelect from "./entity-select";
import SlotForm from "./slot-form";
import WeekGrid from "./week-grid";

type TimetablePageProps = {
  searchParams: Promise<{ vue?: string; id?: string }>;
};

const ONGLETS: { vue: Vue; label: string }[] = [
  { vue: "classe", label: "Classes" },
  { vue: "enseignant", label: "Enseignants" },
  { vue: "salle", label: "Salles" },
];

export default async function TimetablePage({ searchParams }: TimetablePageProps) {
  const { membre, db } = await exigerRole(...VIE_SCOLAIRE);
  const params = await searchParams;

  const estFormateur = membre.role === "FORMATEUR";
  const estDirecteur = estPedagogie(membre.role);

  // Un formateur ne voit que son propre emploi du temps
  const vue: Vue = estFormateur
    ? "enseignant"
    : params.vue === "enseignant" || params.vue === "salle"
      ? params.vue
      : "classe";

  const [sessions, fiches, salles, maFiche] = await Promise.all([
    db.session.findMany({
      where: { dateFin: { gte: dateDuJour() }, archiveLe: null },
      orderBy: [{ dateDebut: "asc" }],
      include: {
        formation: { select: { intitule: true } },
        anneeAcademique: { select: { libelle: true } },
      },
    }),
    db.enseignant.findMany({ where: { actif: true }, orderBy: [{ nom: "asc" }, { prenom: "asc" }] }),
    db.salle.findMany({ where: { active: true }, orderBy: { nom: "asc" } }),
    // Fiche professeur reliée au compte connecté (pour un formateur)
    db.enseignant.findFirst({ where: { membreId: membre.id } }),
  ]);

  const enseignants = fiches.map((e) => ({ id: e.id, nom: nomEnseignant(e) }));

  // Options de la liste selon la vue
  let groupes: { label: string; options: { id: string; label: string }[] }[];
  if (vue === "classe") {
    const parAnnee = new Map<string, { id: string; label: string }[]>();
    for (const s of sessions) {
      const cle = s.anneeAcademique ? `Année ${s.anneeAcademique.libelle}` : "Formations courtes";
      parAnnee.set(cle, [...(parAnnee.get(cle) ?? []), { id: s.id, label: `${s.formation.intitule} · ${s.nom}` }]);
    }
    groupes = [...parAnnee.entries()].map(([label, options]) => ({ label, options }));
  } else if (vue === "enseignant") {
    groupes = [{ label: "", options: enseignants.map((e) => ({ id: e.id, label: e.nom })) }];
  } else {
    groupes = [{ label: "", options: salles.map((s) => ({ id: s.id, label: s.nom })) }];
  }

  const idsPossibles = groupes.flatMap((g) => g.options.map((o) => o.id));
  const id = estFormateur
    ? maFiche?.id
    : params.id && idsPossibles.includes(params.id)
      ? params.id
      : idsPossibles[0];

  const emploi = id ? await chargerEmploiDuTemps(db, vue, id) : null;

  const sessionChoisie = vue === "classe" ? sessions.find((s) => s.id === id) : undefined;
  const semaines = sessionChoisie ? nbSemaines(sessionChoisie.dateDebut, sessionChoisie.dateFin) : 0;
  const jourDakar = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    timeZone: "Africa/Dakar",
  }).format(new Date());
  const jourInitial = JOURS.find((jour) => jour.label.toLocaleLowerCase("fr-FR") === jourDakar)?.valeur ?? "LUNDI";
  const joursPlanifies = new Set(emploi?.creneaux.map((creneau) => creneau.jour) ?? []).size;

  // Classe : programme de sa formation, affectations et séances réellement faites (appels)
  const [programme, affectationsBrutes, seancesFaites] = sessionChoisie
    ? await Promise.all([
        db.matiere.findMany({
          where: { formationId: sessionChoisie.formationId, active: true },
          orderBy: [{ semestre: "asc" }, { ordre: "asc" }, { intitule: "asc" }],
          select: { id: true, intitule: true, volumeHoraire: true, enseignantHabituelId: true },
        }),
        db.affectation.findMany({
          where: { sessionId: sessionChoisie.id },
          orderBy: { matiere: "asc" },
          include: { enseignant: { select: { prenom: true, nom: true } } },
        }),
        db.seance.findMany({
          where: { sessionId: sessionChoisie.id, matiereId: { not: null } },
          select: { matiereId: true, heureDebut: true, heureFin: true },
        }),
      ])
    : [[], [], []];

  const affectations: LigneAffectation[] = affectationsBrutes.map((a) => {
    const coursMatiere = (emploi?.creneaux ?? []).filter((c) =>
      a.matiereId ? c.matiereId === a.matiereId : c.matiere.toLowerCase() === a.matiere.toLowerCase(),
    );
    const minutesRealisees = seancesFaites
      .filter((s) => s.matiereId === a.matiereId)
      .reduce((t, s) => t + ((s.heureFin ?? 0) - (s.heureDebut ?? 0)), 0);
    return {
      id: a.id,
      matiere: a.matiere,
      matiereId: a.matiereId,
      enseignantId: a.enseignantId,
      enseignant: nomEnseignant(a.enseignant),
      volumeHoraire: a.volumeHoraire,
      heuresHebdo: dureeTotaleHebdo(coursMatiere),
      heuresProgrammees: Math.round((minutesHebdo(coursMatiere) / 60) * semaines),
      heuresRealisees: Math.round((minutesRealisees / 60) * 10) / 10,
    };
  });

  // Matières du programme sans professeur dans cette classe
  const nonAffectees = programme.filter((m) => !affectations.some((a) => a.matiereId === m.id));

  const messageVide = estFormateur
    ? "Votre compte n'est pas encore relié à une fiche professeur. Demandez à la direction de le faire."
    : vue === "classe"
      ? "Aucune session en cours. Ouvrez une session depuis les formations."
      : vue === "enseignant"
        ? "Aucun professeur. Ajoutez vos professeurs dans le menu Professeurs."
        : "Aucune salle. Ajoutez vos salles dans les Paramètres.";

  return (
    <div className="mx-auto max-w-7xl">
      <header className="relative overflow-hidden rounded-lg border border-navy-700 bg-navy-900 px-5 py-5 text-white shadow-[var(--shadow-card)] sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-7 sm:py-6">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gold-500" aria-hidden="true" />
        <div className="min-w-0 pl-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-500">Organisation des cours</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Emplois du temps</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70">
            Une semaine lisible pour coordonner les classes, les professeurs et les salles.
          </p>
        </div>
        {emploi && id && (
          <a
            href={`/timetable/pdf?vue=${vue}&id=${id}`}
            className="mt-4 inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-gold-500 px-4 font-semibold text-navy-900 transition-colors hover:bg-[#D4B570] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:mt-0"
          >
            <Download size={18} aria-hidden="true" />
            Exporter en PDF
          </a>
        )}
      </header>

      {!estFormateur && (
        <nav
          aria-label="Type d'emploi du temps"
          className="mt-5 flex w-full gap-1 overflow-x-auto rounded-md border border-border bg-surface-200 p-1 sm:inline-flex sm:w-auto"
        >
          {ONGLETS.map((o) => (
            <Link
              key={o.vue}
              href={`/timetable?vue=${o.vue}`}
              aria-current={vue === o.vue ? "page" : undefined}
              className={`flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-sm px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-700 sm:flex-none sm:px-5 ${
                vue === o.vue ? "bg-navy-900 font-semibold text-white" : "text-ink-muted hover:bg-surface-100 hover:text-ink"
              }`}
            >
              {o.label}
            </Link>
          ))}
        </nav>
      )}

      {!id ? (
        <div className="mt-5 rounded-lg border border-dashed border-border bg-surface-200 px-6 py-12 text-center">
          <CalendarDays className="mx-auto text-gold-700" size={28} aria-hidden="true" />
          <p className="mt-3 font-semibold">{messageVide}</p>
          {vue === "salle" && estDirecteur && (
            <Link href="/settings" className="mt-3 inline-block text-sm font-semibold text-gold-700 hover:underline">
              Ajouter des salles →
            </Link>
          )}
          {vue === "enseignant" && !estFormateur && (
            <Link href="/teachers" className="mt-3 inline-block text-sm font-semibold text-gold-700 hover:underline">
              Ajouter des professeurs →
            </Link>
          )}
        </div>
      ) : (
        <>
          {!estFormateur && (
            <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border bg-surface-200 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5">
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Afficher le planning de
              </span>
              <EntitySelect
                vue={vue}
                valeur={id}
                groupes={groupes}
                label={vue === "classe" ? "Classe" : vue === "enseignant" ? "Enseignant" : "Salle"}
              />
            </div>
          )}

          {emploi && (
            <div className="mt-5 space-y-5">
              <section className="overflow-hidden rounded-lg border border-border bg-surface-200">
                <div className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gold-100 text-gold-700">
                    {vue === "enseignant" ? (
                      <GraduationCap size={20} aria-hidden="true" />
                    ) : vue === "classe" ? (
                      <Users size={20} aria-hidden="true" />
                    ) : (
                      <CalendarDays size={20} aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-lg font-semibold sm:text-xl">{emploi.titre}</h2>
                    <p className="mt-1 text-sm text-ink-muted">{emploi.sousTitre}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border">
                  <div className="px-4 py-3 sm:px-5">
                    <p className="text-xs text-ink-muted">Cours par semaine</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {emploi.creneaux.length}
                      <span className="ml-1 text-xs font-normal text-ink-muted">
                        {emploi.creneaux.length === 1 ? "cours" : "cours"}
                      </span>
                    </p>
                  </div>
                  <div className="px-4 py-3 sm:px-5">
                    <p className="text-xs text-ink-muted">Jours occupés</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {joursPlanifies}
                      <span className="ml-1 text-xs font-normal text-ink-muted">
                        sur {emploi.creneaux.some((creneau) => creneau.jour === "DIMANCHE") ? 7 : 6} jours
                      </span>
                    </p>
                  </div>
                </div>
              </section>

              {vue === "classe" && (
                <AssignmentsPanel
                  sessionId={id}
                  formationId={sessionChoisie?.formationId ?? ""}
                  affectations={affectations}
                  enseignants={enseignants}
                  programme={programme}
                  nonAffectees={nonAffectees.map((m) => ({
                    id: m.id,
                    intitule: m.intitule,
                    habituel: enseignants.find((e) => e.id === m.enseignantHabituelId)?.nom ?? null,
                  }))}
                  peutModifier={estDirecteur}
                />
              )}

              {vue === "classe" && estDirecteur && (
                <details
                  open={emploi.creneaux.length === 0}
                  className="group rounded-lg border border-border bg-surface-200"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-4 font-semibold transition-colors hover:bg-surface-100 sm:px-5">
                    <span className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-full bg-gold-500 text-navy-900">+</span>
                      Ajouter un cours
                    </span>
                    <span className="text-sm font-normal text-ink-muted group-open:hidden">Afficher le formulaire</span>
                    <span className="hidden text-sm font-normal text-ink-muted group-open:inline">Replier</span>
                  </summary>
                  <div className="border-t border-border p-5">
                    <SlotForm
                      key={id}
                      sessionId={id}
                      enseignants={enseignants}
                      salles={salles.map((s) => ({ id: s.id, nom: s.nom }))}
                      formationId={sessionChoisie?.formationId ?? ""}
                      matieres={programme}
                      affectations={affectations.map((a) => ({ matiereId: a.matiereId, enseignantId: a.enseignantId }))}
                    />
                  </div>
                </details>
              )}

              <WeekGrid
                key={id}
                creneaux={emploi.creneaux}
                peutModifier={vue === "classe" && estDirecteur}
                jourInitial={jourInitial}
                edition={
                  vue === "classe" && estDirecteur && sessionChoisie
                    ? {
                        sessionId: sessionChoisie.id,
                        formationId: sessionChoisie.formationId,
                        enseignants,
                        salles: salles.map((s) => ({ id: s.id, nom: s.nom })),
                        matieres: programme,
                        affectations: affectations.map((a) => ({
                          matiereId: a.matiereId,
                          enseignantId: a.enseignantId,
                        })),
                      }
                    : undefined
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
