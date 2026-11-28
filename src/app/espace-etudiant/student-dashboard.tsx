import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Clock3,
  GraduationCap,
  MessageSquareText,
  ReceiptText,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { classeTaux, tauxAssiduite, type Compteurs, type StatutPresence } from "@/lib/presences";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate, formatFcfa } from "@/lib/format";
import ReclamationForm from "./reclamation-form";

type Inscription = {
  id: string;
  session: {
    nom: string;
    dateDebut: Date;
    dateFin: Date;
    formation: { intitule: string };
    anneeAcademique: { libelle: string } | null;
  };
  echeances: {
    id: string;
    libelle: string;
    montantDu: number;
    montantPaye: number;
    dateLimite: Date;
    statut: string;
  }[];
};

type PresenceEtudiante = {
  statut: StatutPresence;
  seance: { date: Date; matiere: string | null };
};

type NoteEtudiante = {
  id: string;
  valeur: number | null;
  updatedAt: Date;
  evaluation: {
    intitule: string;
    bareme: number;
    date: Date | null;
    verrouillee: boolean;
    matiere: { intitule: string };
  };
};

type ReclamationEtudiante = {
  id: string;
  noteId: string;
  statut: "A_TRAITER" | "CHEZ_PROFESSEUR" | "REPONSE_PROFESSEUR" | "CLOTUREE";
  messageEtudiant: string;
  reponseAdministration: string | null;
  valeurFinale: number | null;
  createdAt: Date;
  clotureeLe: Date | null;
  note: {
    evaluation: {
      intitule: string;
      bareme: number;
      matiere: { intitule: string };
    };
  };
};

type Creneau = {
  id: string;
  jour: string;
  heureDebut: number;
  heureFin: number;
  matiere: string;
  salle: { nom: string } | null;
  enseignant: { prenom: string; nom: string } | null;
  session: { nom: string; formation: { intitule: string } };
};

type StudentDashboardProps = {
  prenom: string;
  nom: string;
  matricule: string | null;
  institut: { nom: string; ville: string | null };
  inscriptions: Inscription[];
  presences: PresenceEtudiante[];
  compteursPresence: Compteurs;
  notes: NoteEtudiante[];
  reclamations: ReclamationEtudiante[];
  creneaux: Creneau[];
  changerEtablissement: boolean;
};

const JOURS: Record<string, string> = {
  LUNDI: "Lundi",
  MARDI: "Mardi",
  MERCREDI: "Mercredi",
  JEUDI: "Jeudi",
  VENDREDI: "Vendredi",
  SAMEDI: "Samedi",
  DIMANCHE: "Dimanche",
};

const ORDRE_JOURS = Object.keys(JOURS);
const heure = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")} h ${String(minutes % 60).padStart(2, "0")}`;
const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const pourcentage = (valeur: number | null) => (valeur === null ? "—" : `${valeur}%`);
const formateurJour = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  timeZone: "Africa/Dakar",
});
const ETATS_RECLAMATION: Record<ReclamationEtudiante["statut"], { label: string; classe: string; message: string }> = {
  A_TRAITER: {
    label: "Reçue par l’administration",
    classe: "bg-warning-soft text-warning",
    message: "Votre demande est en attente d’examen par l’administration.",
  },
  CHEZ_PROFESSEUR: {
    label: "En vérification",
    classe: "bg-info-soft text-info",
    message: "La demande a été transmise au professeur concerné pour vérification.",
  },
  REPONSE_PROFESSEUR: {
    label: "Décision de l’administration",
    classe: "bg-gold-100 text-navy-900",
    message: "Le professeur a répondu. L’administration examine maintenant la demande.",
  },
  CLOTUREE: {
    label: "Réponse disponible",
    classe: "bg-success-soft text-success",
    message: "L’administration a terminé le traitement de votre demande.",
  },
};
const formateurDateComplete = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Africa/Dakar",
});
const formateurHeureDakar = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Africa/Dakar",
});

function SectionTitre({
  icone: Icone,
  titre,
  ancre,
}: {
  icone: typeof BookOpen;
  titre: string;
  ancre?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gold-100 text-navy-900">
        <Icone size={19} aria-hidden="true" />
      </span>
      <div>
        <h2 id={ancre} className="font-semibold text-navy-900">
          {titre}
        </h2>
      </div>
    </div>
  );
}

export default function StudentDashboard({
  prenom,
  nom,
  matricule,
  institut,
  inscriptions,
  presences,
  compteursPresence,
  notes,
  reclamations,
  creneaux,
  changerEtablissement,
}: StudentDashboardProps) {
  const assiduite = tauxAssiduite(compteursPresence);
  const echeances = inscriptions.flatMap((inscription) => inscription.echeances);
  const totalDu = echeances.reduce((total, e) => total + e.montantDu, 0);
  const totalPaye = echeances.reduce((total, e) => total + Math.min(e.montantPaye, e.montantDu), 0);
  const reste = Math.max(0, totalDu - totalPaye);
  const aujourdhui = dateDuJour();
  const echeancesEnRetard = echeances
    .filter((e) => e.montantDu > e.montantPaye && e.dateLimite < aujourdhui)
    .sort((a, b) => a.dateLimite.getTime() - b.dateLimite.getTime());
  const prochaineEcheance = echeances
    .filter((e) => e.montantDu > e.montantPaye && e.dateLimite >= aujourdhui)
    .sort((a, b) => a.dateLimite.getTime() - b.dateLimite.getTime())[0];
  const calendrier = [...creneaux].sort(
    (a, b) => ORDRE_JOURS.indexOf(a.jour) - ORDRE_JOURS.indexOf(b.jour) || a.heureDebut - b.heureDebut,
  );
  const maintenant = new Date();
  const cleJour = formateurJour.format(maintenant).toLocaleUpperCase("fr-FR");
  const maintenantFormate = formateurHeureDakar.formatToParts(maintenant);
  const minuteActuelle =
    Number(maintenantFormate.find((partie) => partie.type === "hour")?.value ?? 0) * 60 +
    Number(maintenantFormate.find((partie) => partie.type === "minute")?.value ?? 0);
  const coursDuJour = calendrier.filter((cours) => cours.jour === cleJour);
  const coursEnCours = coursDuJour.find(
    (cours) => cours.heureDebut <= minuteActuelle && cours.heureFin > minuteActuelle,
  );
  const prochainCoursDuJour = coursDuJour.find((cours) => cours.heureDebut > minuteActuelle);
  const joursAvecCours = ORDRE_JOURS.flatMap((jour) => {
    const cours = calendrier.filter((element) => element.jour === jour);
    return cours.length ? [{ jour, cours }] : [];
  });
  return (
    <div className="mx-auto max-w-7xl">
      <nav
        aria-label="Navigation de l’espace étudiant"
        className="mb-6 flex gap-2 overflow-x-auto border-b border-border pb-3 text-sm defilement-masque"
      >
        {[
          ["#formations", "Mes formations"],
          ["#horaires", "Emploi du temps"],
          ["#assiduite", "Assiduité"],
          ["#resultats", "Résultats"],
          ["#frais", "Frais de scolarité"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="shrink-0 rounded-full border border-border bg-surface-200 px-3.5 py-2 font-medium text-ink-muted transition-colors hover:border-navy-700 hover:text-navy-900"
          >
            {label}
          </a>
        ))}
      </nav>

      <section className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-7 text-white sm:px-9 sm:py-9">
        <div className="absolute -right-10 -top-20 size-64 rounded-full border border-white/10" aria-hidden="true" />
        <div className="absolute -right-2 -top-12 size-48 rounded-full border border-gold-500/25" aria-hidden="true" />
        <div className="relative grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-gold-500">
              <ShieldCheck size={15} aria-hidden="true" />
              Espace étudiant · {institut.nom}
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Bonjour, {prenom}.
            </h1>
            <p className="mt-3 max-w-xl leading-relaxed text-white/70">
              Retrouvez ici les informations utiles à votre parcours et à votre scolarité.
              {institut.ville && <> Votre établissement se trouve à {institut.ville}.</>}
            </p>
            <p className="mt-4 text-sm font-medium capitalize text-white/90">
              {formateurDateComplete.format(maintenant)}
            </p>
          </div>
          <div className="min-w-52 border-l-2 border-gold-500 pl-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">Dossier étudiant</p>
            <p className="mt-1 text-lg font-semibold">{prenom} {nom}</p>
            <p className="mt-1 font-mono text-sm text-white/65">
              {matricule ? `N° ${matricule}` : "Matricule non renseigné"}
            </p>
          </div>
        </div>
        <div className="relative mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-sm">
          <span className="inline-flex items-center gap-2 text-white/80">
            <GraduationCap size={17} className="text-gold-500" aria-hidden="true" />
            {inscriptions.length} formation{inscriptions.length === 1 ? "" : "s"} active{inscriptions.length === 1 ? "" : "s"}
          </span>
          {changerEtablissement && (
            <Link
              href="/espace-etudiant"
              className="inline-flex items-center gap-1 font-medium text-gold-500 hover:text-white"
            >
              Changer d’établissement <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
          <Link
            href="/espace-etudiant/securite"
            className="inline-flex items-center gap-1 font-medium text-gold-500 hover:text-white"
          >
            Sécurité du compte <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section aria-label="Résumé de ma scolarité" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-border bg-surface-200 p-4">
          <p className="text-sm text-ink-muted">Assiduité</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <p className={`text-3xl font-semibold tabular-nums ${classeTaux(assiduite)}`}>
              {pourcentage(assiduite)}
            </p>
            <p className="pb-1 text-xs text-ink-muted">
              {Object.values(compteursPresence).reduce((total, valeur) => total + valeur, 0)} séances
            </p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-100">
            <div className="h-full rounded-full bg-gold-500 transition-[width]" style={{ width: `${assiduite ?? 0}%` }} />
          </div>
        </article>
        <article className="rounded-xl border border-border bg-surface-200 p-4">
          <p className="text-sm text-ink-muted">Frais restant à payer</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-navy-900">{formatFcfa(reste)}</p>
          <p className="mt-1 text-xs text-ink-muted">Sur {formatFcfa(totalDu)} de frais enregistrés</p>
        </article>
        <article className="rounded-xl border border-border bg-surface-200 p-4">
          <p className="text-sm text-ink-muted">Notes saisies</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-navy-900">{notes.length}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {notes.length === 1 ? "Note enregistrée dans votre dossier" : "Notes enregistrées dans votre dossier"}
          </p>
        </article>
        <article className="rounded-xl border border-border bg-surface-200 p-4">
          <p className="text-sm text-ink-muted">Prochaine échéance</p>
          {echeancesEnRetard.length ? (
            <>
              <p className="mt-2 text-lg font-semibold text-danger">
                {echeancesEnRetard.length} échéance{echeancesEnRetard.length === 1 ? "" : "s"} en retard
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                À régulariser · {formatFcfa(echeancesEnRetard.reduce(
                  (total, echeance) => total + echeance.montantDu - echeance.montantPaye,
                  0,
                ))}
              </p>
            </>
          ) : prochaineEcheance ? (
            <>
              <p className="mt-2 text-lg font-semibold text-navy-900">{formatDate(prochaineEcheance.dateLimite)}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {prochaineEcheance.libelle} · {formatFcfa(prochaineEcheance.montantDu - prochaineEcheance.montantPaye)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm font-medium text-ink">
              {echeances.length ? "Aucune échéance à venir" : "Aucun échéancier disponible"}
            </p>
          )}
        </article>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section
          aria-labelledby="cours-du-jour"
          className="scroll-mt-24 overflow-hidden rounded-xl border border-gold-500/40 bg-gradient-to-br from-gold-100/70 to-surface-200 p-5 sm:p-6 lg:col-span-2"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <SectionTitre icone={Clock3} titre="Aujourd’hui à l’établissement" ancre="cours-du-jour" />
            <span className="rounded-full border border-gold-500/30 bg-surface-200 px-3 py-1 text-xs font-medium text-navy-900">
              {heure(minuteActuelle)} · Dakar
            </span>
          </div>
          {coursDuJour.length ? (
            <>
              <p className="mt-4 text-sm text-ink-muted">
                {coursEnCours
                  ? "Un cours est en cours."
                  : prochainCoursDuJour
                    ? "Voici votre programme pour aujourd’hui."
                    : "Votre journée de cours est terminée."}
              </p>
              <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {coursDuJour.map((cours) => {
                  const enCours = cours.id === coursEnCours?.id;
                  const prochain = cours.id === prochainCoursDuJour?.id;
                  const termine = cours.heureFin <= minuteActuelle;
                  return (
                    <li
                      key={cours.id}
                      className={`rounded-lg border bg-surface-200 p-4 ${
                        enCours ? "border-navy-900 ring-1 ring-navy-900" : "border-border"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-mono text-sm font-semibold tabular-nums text-navy-900">
                          {heure(cours.heureDebut)}–{heure(cours.heureFin)}
                        </p>
                        {enCours ? (
                          <span className="rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success">
                            En cours
                          </span>
                        ) : prochain ? (
                          <span className="rounded-full bg-gold-100 px-2.5 py-1 text-[11px] font-semibold text-navy-900">
                            À venir
                          </span>
                        ) : termine ? (
                          <span className="text-[11px] text-ink-muted">Terminé</span>
                        ) : null}
                      </div>
                      <p className="mt-3 font-semibold text-ink">{cours.matiere}</p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {cours.session.formation.intitule} · {cours.session.nom}
                      </p>
                      <p className="mt-2 text-xs text-ink-muted">
                        {[cours.enseignant && `${cours.enseignant.prenom} ${cours.enseignant.nom}`, cours.salle?.nom]
                          .filter(Boolean)
                          .join(" · ") || "Salle ou professeur à confirmer auprès de l’établissement"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="mt-4 rounded-lg border border-dashed border-gold-500/40 bg-surface-200/70 p-4 text-sm leading-relaxed text-ink-muted">
              Aucun cours n’est inscrit à l’emploi du temps aujourd’hui. Consultez le programme hebdomadaire ci-dessous pour les autres journées.
            </p>
          )}
        </section>

        <section id="formations" className="scroll-mt-24 rounded-xl border border-border bg-surface-200 p-5 sm:p-6">
          <SectionTitre icone={BookOpen} titre="Mon parcours" />
          {inscriptions.length ? (
            <ul className="mt-5 divide-y divide-border">
              {inscriptions.map((inscription) => (
                <li key={inscription.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-gold-500">
                    <GraduationCap size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{inscription.session.formation.intitule}</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      {inscription.session.anneeAcademique?.libelle ?? inscription.session.nom}
                      {" · "}{inscription.session.nom}
                    </p>
                    <p className="mt-2 text-xs text-ink-muted">
                      Du {formatDate(inscription.session.dateDebut)} au {formatDate(inscription.session.dateFin)}
                    </p>
                  </div>
                  <span className="hidden self-start rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success sm:inline-flex">
                    En cours
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 rounded-lg border border-dashed border-border p-4 text-sm leading-relaxed text-ink-muted">
              Aucune inscription active n’est associée à votre dossier. Contactez l’établissement si cette information vous semble incorrecte.
            </p>
          )}
        </section>

        <section id="assiduite" className="scroll-mt-24 rounded-xl border border-border bg-surface-200 p-5 sm:p-6">
          <SectionTitre icone={CalendarDays} titre="Mon assiduité" />
          <div className="mt-5 flex items-center gap-5">
            <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-full border-[5px] border-gold-500/70 bg-surface-100">
              <span className={`text-xl font-semibold tabular-nums ${classeTaux(assiduite)}`}>{pourcentage(assiduite)}</span>
              <span className="text-[10px] uppercase tracking-wide text-ink-muted">présence</span>
            </div>
            <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <p className="text-ink-muted">Présent <strong className="float-right text-ink">{compteursPresence.PRESENT}</strong></p>
              <p className="text-ink-muted">Absent <strong className="float-right text-ink">{compteursPresence.ABSENT}</strong></p>
              <p className="text-ink-muted">En retard <strong className="float-right text-ink">{compteursPresence.RETARD}</strong></p>
              <p className="text-ink-muted">Excusé <strong className="float-right text-ink">{compteursPresence.EXCUSE}</strong></p>
            </div>
          </div>
          <h3 className="mt-6 border-t border-border pt-4 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Dernières séances
          </h3>
          {presences.length ? (
            <ul className="mt-2 divide-y divide-border">
              {presences.map((presence, index) => (
                <li key={`${presence.seance.date.toISOString()}-${presence.seance.matiere}-${index}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate font-medium">{presence.seance.matiere ?? "Cours"}</span>
                  <span className="shrink-0 text-xs text-ink-muted">{formatDate(presence.seance.date)}</span>
                  <span className="shrink-0 text-xs font-semibold text-ink">{presence.statut === "PRESENT" ? "Présent" : presence.statut === "ABSENT" ? "Absent" : presence.statut === "RETARD" ? "Retard" : "Excusé"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">Votre établissement n’a pas encore enregistré de présence.</p>
          )}
        </section>

        <section id="horaires" className="scroll-mt-24 rounded-xl border border-border bg-surface-200 p-5 sm:p-6">
          <SectionTitre icone={Clock3} titre="Emploi du temps hebdomadaire" />
          {joursAvecCours.length ? (
            <div className="mt-5 space-y-4">
              {joursAvecCours.map(({ jour, cours }) => (
                <section key={jour} aria-label={`Cours du ${JOURS[jour].toLocaleLowerCase("fr-FR")}`}>
                  <h3 className="flex items-center gap-2 border-b border-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    {JOURS[jour]}
                    {jour === cleJour && (
                      <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[10px] tracking-normal text-navy-900">
                        Aujourd’hui
                      </span>
                    )}
                  </h3>
                  <ul className="divide-y divide-border">
                    {cours.map((element) => (
                      <li key={element.id} className="flex gap-3 py-3 last:pb-1">
                        <span className="w-[5.5rem] shrink-0 pt-0.5 font-mono text-xs tabular-nums text-ink-muted">
                          {heure(element.heureDebut)}–{heure(element.heureFin)}
                        </span>
                        <div className="min-w-0 border-l-2 border-gold-500 pl-3">
                          <p className="truncate text-sm font-semibold">{element.matiere}</p>
                          <p className="mt-1 truncate text-xs text-ink-muted">
                            {element.session.formation.intitule} · {element.session.nom}
                          </p>
                          <p className="mt-1 text-xs text-ink-muted">
                            {[element.enseignant && `${element.enseignant.prenom} ${element.enseignant.nom}`, element.salle?.nom]
                              .filter(Boolean)
                              .join(" · ") || "Salle ou professeur à confirmer auprès de l’établissement"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm leading-relaxed text-ink-muted">
              Aucun cours hebdomadaire n’est encore programmé pour vos formations actives.
            </p>
          )}
        </section>

        <section id="resultats" className="scroll-mt-24 rounded-xl border border-border bg-surface-200 p-5 sm:p-6">
          <SectionTitre icone={GraduationCap} titre="Mes notes" />
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Vos notes apparaissent dès leur saisie. Elles restent provisoires jusqu’au verrouillage de l’évaluation par l’établissement.
          </p>
          {notes.length ? (
            <ul className="mt-3 divide-y divide-border">
              {notes.map((note) => (
                <li key={note.id} className="py-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{note.evaluation.matiere.intitule}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="truncate text-xs text-ink-muted">
                          {note.evaluation.intitule} · {formatDate(note.evaluation.date ?? note.updatedAt)}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            note.evaluation.verrouillee
                              ? "bg-success-soft text-success"
                              : "bg-warning-soft text-warning"
                          }`}
                        >
                          {note.evaluation.verrouillee ? "Finalisée" : "Provisoire"}
                        </span>
                      </div>
                    </div>
                    <p className="shrink-0 rounded-lg bg-surface-100 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-navy-900">
                      {note.valeur === null ? "—" : nombre.format(note.valeur / 100)}
                      <span className="font-sans font-normal text-ink-muted">/{note.evaluation.bareme}</span>
                    </p>
                  </div>
                  <details className="group mt-3 rounded-lg border border-border bg-surface-100 px-3.5 py-2.5">
                    <summary className="cursor-pointer list-none text-xs font-semibold text-navy-900 marker:hidden">
                      <span className="inline-flex items-center gap-2">
                        <MessageSquareText size={14} aria-hidden="true" />
                        Réclamer cette note ou consulter mes demandes
                      </span>
                    </summary>
                    <div className="mt-3 border-t border-border pt-3">
                      {reclamations
                        .filter((reclamation) => reclamation.noteId === note.id)
                        .map((reclamation) => {
                          const etat = ETATS_RECLAMATION[reclamation.statut];
                          return (
                            <article key={reclamation.id} className="mb-3 rounded-md border border-border bg-surface-200 p-3 last:mb-0">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${etat.classe}`}>
                                  {etat.label}
                                </span>
                                <span className="text-[11px] text-ink-muted">{formatDate(reclamation.createdAt)}</span>
                              </div>
                              <p className="mt-2 text-xs leading-relaxed text-ink-muted">{etat.message}</p>
                              <p className="mt-2 whitespace-pre-wrap text-sm">{reclamation.messageEtudiant}</p>
                              {reclamation.statut === "CLOTUREE" && (
                                <div className="mt-3 rounded-md bg-success-soft p-3">
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-success">
                                    Réponse de l’administration
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                                    {reclamation.reponseAdministration}
                                  </p>
                                  <p className="mt-2 text-xs font-medium text-ink">
                                    Note après traitement :{" "}
                                    {reclamation.valeurFinale === null
                                      ? "—"
                                      : `${nombre.format(reclamation.valeurFinale / 100)}/${reclamation.note.evaluation.bareme}`}
                                    {reclamation.clotureeLe && <> · {formatDate(reclamation.clotureeLe)}</>}
                                  </p>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      {reclamations.filter(
                        (reclamation) =>
                          reclamation.noteId === note.id && reclamation.statut !== "CLOTUREE",
                      ).length === 0 && (
                        <ReclamationForm noteId={note.id} />
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">Aucune note n’a encore été saisie pour vos inscriptions actives.</p>
          )}
        </section>

        <section id="frais" className="scroll-mt-24 rounded-xl border border-border bg-surface-200 p-5 sm:p-6 lg:col-span-2">
          <SectionTitre icone={Wallet} titre="Mes frais de scolarité" />
          <div className="mt-5 grid gap-5 md:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-xl bg-navy-900 p-5 text-white">
              <p className="text-sm text-white/70">Reste à payer</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-gold-500">{formatFcfa(reste)}</p>
              <div className="mt-4 flex justify-between border-t border-white/15 pt-3 text-xs text-white/70">
                <span>Déjà réglé</span><strong className="text-white">{formatFcfa(totalPaye)}</strong>
              </div>
              <div className="mt-2 flex justify-between text-xs text-white/70">
                <span>Total enregistré</span><strong className="text-white">{formatFcfa(totalDu)}</strong>
              </div>
            </div>
            {echeances.length ? (
              <ul className="divide-y divide-border">
                {echeances
                  .filter((e) => e.montantDu > e.montantPaye)
                  .sort((a, b) => a.dateLimite.getTime() - b.dateLimite.getTime())
                  .slice(0, 4)
                  .map((echeance) => {
                    const enRetard = echeance.dateLimite < aujourdhui;
                    return (
                      <li key={echeance.id} className="flex items-center gap-3 py-3 first:pt-0">
                        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${enRetard ? "bg-danger-soft text-danger" : "bg-gold-100 text-navy-900"}`}>
                          <ReceiptText size={17} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{echeance.libelle}</p>
                          <p className={`mt-1 text-xs ${enRetard ? "font-semibold text-danger" : "text-ink-muted"}`}>
                            {enRetard ? "En retard · limite" : "À régler avant le"} {formatDate(echeance.dateLimite)}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatFcfa(echeance.montantDu - echeance.montantPaye)}</p>
                      </li>
                    );
                  })}
                {echeances.every((e) => e.montantDu <= e.montantPaye) && (
                  <li className="py-3 text-sm text-ink-muted">Toutes les échéances enregistrées sont réglées.</li>
                )}
              </ul>
            ) : (
              <p className="self-center text-sm leading-relaxed text-ink-muted">
                Aucun échéancier de paiement n’est disponible pour vos inscriptions.
              </p>
            )}
          </div>
          <p className="mt-4 text-xs text-ink-muted">
            Pour effectuer un règlement ou signaler une erreur, contactez le service de scolarité de votre établissement.
          </p>
        </section>
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border py-5 text-xs text-ink-muted">
        <p>Kalaas · Votre parcours, simplement.</p>
        <Link href="/espace-etudiant/securite" className="inline-flex items-center gap-1.5 hover:text-navy-900">
          <ShieldCheck size={14} aria-hidden="true" /> Gérer la sécurité du compte
        </Link>
      </footer>
    </div>
  );
}
