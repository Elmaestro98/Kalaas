import type { ReactNode } from "react";
import Link from "next/link";
import {
  BellRing,
  BookOpen,
  CalendarClock,
  Mail,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  FileText,
  MessageSquareText,
  PenLine,
  Users,
} from "lucide-react";
import { getContexte } from "@/lib/tenant";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate, formatFcfa, formatNombre } from "@/lib/format";
import { LIBELLES_ROLES } from "@/lib/roles";

// Tableaux de bord limités : assistant(e) de direction et conseiller pédagogique

function Chiffre({ label, valeur, detail, href }: { label: string; valeur: string; detail?: string; href?: string }) {
  const contenu = (
    <>
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{valeur}</p>
      {detail && <p className="mt-1 text-xs text-ink-muted">{detail}</p>}
    </>
  );
  const style = "block rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]";
  return href ? (
    <Link href={href} className={`${style} hover:border-gold-500`}>
      {contenu}
    </Link>
  ) : (
    <div className={style}>{contenu}</div>
  );
}

function Raccourci({ href, icone, texte }: { href: string; icone: ReactNode; texte: string }) {
  return (
    <Link
      href={href}
      className="flex h-11 items-center gap-2 rounded-md border border-border bg-surface-200 px-4 text-sm font-medium text-ink hover:bg-surface-100"
    >
      {icone}
      {texte}
    </Link>
  );
}

function EnTete({ nom, role, sousTitre }: { nom: string; role: string; sousTitre: string }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.14em] text-gold-700 uppercase">{role}</p>
      <h1 className="mt-1 text-2xl font-semibold lg:text-3xl">Bonjour {nom.split(" ")[0]}</h1>
      <p className="mt-1 text-sm text-ink-muted">{sousTitre}</p>
    </div>
  );
}

// ─── Assistant(e) de direction : inscriptions, relances, secrétariat ───

export async function AssistantDashboard() {
  const { membre, db } = await getContexte();
  const aujourdhui = dateDuJour();
  const debutMois = new Date(Date.UTC(aujourdhui.getUTCFullYear(), aujourdhui.getUTCMonth(), 1));
  const ilYa7j = new Date(aujourdhui.getTime() - 7 * 86_400_000);

  const demain = new Date(aujourdhui.getTime() + 86_400_000);
  const [inscritsMois, actifs, retards, relances, dernieres, rdvDuJour, courriersATraiter, obligatoires, dossiers] = await Promise.all([
    db.inscription.count({ where: { date: { gte: debutMois } } }),
    db.inscription.count({ where: { statut: "ACTIVE" } }),
    db.echeance.aggregate({
      where: { statut: { in: ["A_PAYER", "PARTIEL"] }, dateLimite: { lt: aujourdhui }, inscription: { statut: "ACTIVE" } },
      _count: true,
      _sum: { montantDu: true, montantPaye: true },
    }),
    db.relance.count({ where: { createdAt: { gte: ilYa7j } } }),
    db.inscription.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        date: true,
        type: true,
        apprenant: { select: { id: true, prenom: true, nom: true } },
        session: { select: { nom: true } },
      },
    }),
    // Secrétariat : rendez-vous du jour, courrier à traiter, dossiers incomplets
    db.rendezVous.findMany({
      where: { debut: { gte: aujourdhui, lt: demain }, statut: { in: ["PREVU", "REPORTE"] } },
      orderBy: { debut: "asc" },
      select: { id: true, debut: true, personne: true, objet: true },
    }),
    db.courrier.count({ where: { statut: "A_TRAITER" } }),
    db.pieceDossier.findMany({ where: { active: true, obligatoire: true }, select: { id: true } }),
    db.apprenant.findMany({
      where: { archiveLe: null, inscriptions: { some: { statut: "ACTIVE" } } },
      select: { piecesDossier: { select: { pieceId: true } } },
    }),
  ]);
  const resteDu = (retards._sum.montantDu ?? 0) - (retards._sum.montantPaye ?? 0);
  const idsObligatoires = new Set(obligatoires.map((p) => p.id));
  const incomplets =
    idsObligatoires.size === 0
      ? 0
      : dossiers.filter((a) => a.piecesDossier.filter((p) => idsObligatoires.has(p.pieceId)).length < idsObligatoires.size).length;

  return (
    <div className="mx-auto max-w-6xl">
      <EnTete nom={membre.utilisateur.nom} role={LIBELLES_ROLES.ASSISTANT_DIRECTION} sousTitre="Secrétariat : rendez-vous, courrier, dossiers et inscriptions" />

      <div className="mt-6 flex flex-wrap gap-2">
        <Raccourci href="/enrollments/new" icone={<ClipboardList size={18} aria-hidden="true" />} texte="Nouvelle inscription" />
        <Raccourci href="/students" icone={<Users size={18} aria-hidden="true" />} texte="Apprenants" />
        <Raccourci href="/unpaid" icone={<BellRing size={18} aria-hidden="true" />} texte="Impayés et relances" />
        <Raccourci href="/appointments" icone={<CalendarClock size={18} aria-hidden="true" />} texte="Rendez-vous" />
        <Raccourci href="/mail" icone={<Mail size={18} aria-hidden="true" />} texte="Courrier" />
        <Raccourci href="/timetable" icone={<CalendarDays size={18} aria-hidden="true" />} texte="Emplois du temps" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Chiffre label="Rendez-vous aujourd'hui" valeur={formatNombre(rdvDuJour.length)} href="/appointments" />
        <Chiffre label="Courrier à traiter" valeur={formatNombre(courriersATraiter)} href="/mail" />
        <Chiffre
          label="Dossiers incomplets"
          valeur={idsObligatoires.size === 0 ? "—" : formatNombre(incomplets)}
          detail={idsObligatoires.size === 0 ? "liste des pièces à définir" : "pièces obligatoires manquantes"}
          href="/records"
        />
      </div>

      {rdvDuJour.length > 0 && (
        <section className="mt-4 rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
          <h2 className="font-semibold">Rendez-vous du jour</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {rdvDuJour.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3 py-2">
                <span className="w-14 font-semibold tabular-nums">{r.debut.toISOString().slice(11, 16).replace(":", " h ")}</span>
                <span className="font-medium">{r.personne}</span>
                <span className="text-ink-muted">{r.objet}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Chiffre label="Inscriptions ce mois" valeur={formatNombre(inscritsMois)} href="/enrollments" />
        <Chiffre label="Inscrits actifs" valeur={formatNombre(actifs)} href="/students" />
        <Chiffre
          label="Échéances en retard"
          valeur={formatNombre(retards._count)}
          detail={`${formatFcfa(resteDu)} à recouvrer`}
          href="/unpaid"
        />
        <Chiffre label="Relances (7 jours)" valeur={formatNombre(relances)} href="/unpaid" />
      </div>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
        <h2 className="font-semibold">Dernières inscriptions</h2>
        {dernieres.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Aucune inscription pour l&apos;instant.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {dernieres.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <Link href={`/students/${i.apprenant.id}`} className="font-medium text-ink hover:underline">
                  {i.apprenant.prenom} {i.apprenant.nom}
                </Link>
                <span className="text-ink-muted">
                  {i.session.nom} · {i.type === "NOUVELLE" ? "Nouvelle" : "Réinscription"} · {formatDate(i.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ─── Conseiller pédagogique : notes, réclamations, présences ───

export async function ConseillerDashboard() {
  const { membre, db } = await getContexte();
  const aujourdhui = dateDuJour();
  const il30j = new Date(aujourdhui.getTime() - 30 * 86_400_000);

  const [ouvertes, reclamations, absences, presences, sessions, aTraiter, absencesParInscription, visitesMois] = await Promise.all([
    db.evaluation.count({ where: { verrouillee: false } }),
    db.reclamationNote.count({ where: { statut: { in: ["A_TRAITER", "REPONSE_PROFESSEUR"] } } }),
    db.presence.count({ where: { statut: "ABSENT", seance: { date: { gte: il30j } } } }),
    db.presence.count({ where: { seance: { date: { gte: il30j } } } }),
    db.session.count({ where: { archiveLe: null, dateDebut: { lte: aujourdhui }, dateFin: { gte: aujourdhui } } }),
    db.reclamationNote.findMany({
      where: { statut: { in: ["A_TRAITER", "REPONSE_PROFESSEUR"] } },
      orderBy: { createdAt: "asc" },
      take: 6,
      select: {
        id: true,
        statut: true,
        createdAt: true,
        inscription: { select: { apprenant: { select: { prenom: true, nom: true } } } },
        note: { select: { evaluation: { select: { intitule: true, matiere: { select: { intitule: true } } } } } },
      },
    }),
    // Étudiants en alerte : au moins 3 absences sur 30 jours
    db.presence.groupBy({
      by: ["inscriptionId"],
      where: { statut: "ABSENT", seance: { date: { gte: il30j } }, inscription: { statut: "ACTIVE" } },
      _count: { _all: true },
    }),
    db.visiteClasse.count({ where: { date: { gte: il30j } } }),
  ]);
  const enAlerte = absencesParInscription.filter((a) => a._count._all >= 3).length;
  const tauxAbsence = presences > 0 ? Math.round((absences / presences) * 1000) / 10 : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <EnTete
        nom={membre.utilisateur.nom}
        role={LIBELLES_ROLES.CONSEILLER_PEDAGOGIQUE}
        sousTitre="Programme, évaluations, résultats et assiduité"
      />

      <div className="mt-6 flex flex-wrap gap-2">
        <Raccourci href="/grades" icone={<PenLine size={18} aria-hidden="true" />} texte="Notes" />
        <Raccourci href="/grades/report-cards" icone={<FileText size={18} aria-hidden="true" />} texte="Bulletins" />
        <Raccourci href="/attendance" icone={<CalendarCheck size={18} aria-hidden="true" />} texte="Présences" />
        <Raccourci href="/timetable" icone={<CalendarDays size={18} aria-hidden="true" />} texte="Emplois du temps" />
        <Raccourci href="/courses" icone={<BookOpen size={18} aria-hidden="true" />} texte="Programme des formations" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Chiffre label="Étudiants en alerte d'absence" valeur={formatNombre(enAlerte)} detail="3 absences ou plus sur 30 jours" href="/pedagogy/absences" />
        <Chiffre label="Saisie des notes" valeur="Suivre" detail="cours sans évaluation ou notes incomplètes" href="/pedagogy/grading" />
        <Chiffre label="Visites de classe (30 jours)" valeur={formatNombre(visitesMois)} href="/pedagogy/visits" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Chiffre label="Sessions en cours" valeur={formatNombre(sessions)} href="/courses" />
        <Chiffre label="Évaluations non verrouillées" valeur={formatNombre(ouvertes)} detail="notes encore modifiables" href="/grades" />
        <Chiffre label="Réclamations à traiter" valeur={formatNombre(reclamations)} href="/reclamations" />
        <Chiffre
          label="Taux d'absence (30 jours)"
          valeur={`${String(tauxAbsence).replace(".", ",")} %`}
          detail={`${formatNombre(absences)} absences sur ${formatNombre(presences)} présences relevées`}
          href="/attendance"
        />
      </div>

      <section className="mt-6 rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <MessageSquareText size={18} className="text-gold-700" aria-hidden="true" />
            Réclamations de notes en attente
          </h2>
          <Link href="/reclamations" className="text-sm font-medium text-ink hover:underline">
            Tout voir
          </Link>
        </div>
        {aTraiter.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Aucune réclamation en attente.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {aTraiter.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-medium">
                  {r.inscription.apprenant.prenom} {r.inscription.apprenant.nom}
                  <span className="ml-2 font-normal text-ink-muted">
                    {r.note.evaluation.matiere.intitule} · {r.note.evaluation.intitule}
                  </span>
                </span>
                <span className="text-xs text-ink-muted">
                  {r.statut === "A_TRAITER" ? "À transmettre" : "Réponse du professeur reçue"} · {formatDate(r.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
