import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { GraduationCap } from "lucide-react";
import Logo from "@/components/logo";
import { dateDuJour } from "@/lib/echeancier";
import { prisma } from "@/lib/prisma";
import ActivationForm from "./activation-form";
import StudentDashboard from "./student-dashboard";

type Props = {
  searchParams: Promise<{ institut?: string }>;
};

export default async function EspaceEtudiantPage({ searchParams }: Props) {
  const { userId } = await auth();
  const { institut: institutSelectionne } = await searchParams;
  const utilisateur = userId
    ? await prisma.utilisateur.findUnique({
        where: { clerkUserId: userId },
        select: { id: true },
      })
    : null;
  const accesDisponibles = utilisateur
    ? await prisma.accesApprenant.findMany({
        where: { utilisateurId: utilisateur.id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          actif: true,
          institutId: true,
          apprenantId: true,
        },
      })
    : [];
  const acces =
    accesDisponibles.find((a) => a.institutId === institutSelectionne) ??
    (accesDisponibles.length === 1 ? accesDisponibles[0] : null);

  const [institut, apprenant] =
    acces?.actif
      ? await Promise.all([
          prisma.institut.findUnique({
            where: { id: acces.institutId },
            select: { nom: true, ville: true, statut: true },
          }),
          prisma.apprenant.findFirst({
            where: { id: acces.apprenantId, institutId: acces.institutId },
            select: {
              prenom: true,
              nom: true,
              matricule: true,
              inscriptions: {
                where: { statut: "ACTIVE" },
                orderBy: { date: "desc" },
                select: {
                  id: true,
                  session: {
                    select: {
                      id: true,
                      nom: true,
                      dateDebut: true,
                      dateFin: true,
                      formation: { select: { intitule: true } },
                      anneeAcademique: { select: { libelle: true } },
                    },
                  },
                  echeances: {
                    where: { statut: { not: "ANNULEE" } },
                    orderBy: { dateLimite: "asc" },
                    select: {
                      id: true,
                      libelle: true,
                      montantDu: true,
                      montantPaye: true,
                      dateLimite: true,
                      statut: true,
                    },
                  },
                },
              },
            },
          }),
        ])
      : [null, null];
  const etablissements =
    accesDisponibles.length > 1
      ? await prisma.institut.findMany({
          where: { id: { in: accesDisponibles.map((a) => a.institutId) } },
          select: { id: true, nom: true, ville: true },
          orderBy: { nom: "asc" },
        })
      : [];
  const accesActif = Boolean(acces?.actif && institut?.statut === "ACTIF" && apprenant);
  const inscriptionIds = apprenant?.inscriptions.map((inscription) => inscription.id) ?? [];
  const sessionIds = apprenant?.inscriptions.map((inscription) => inscription.session.id) ?? [];
  const aujourdhui = dateDuJour();
  const [presences, notes, repartitionPresences, creneaux, reclamations] =
    accesActif && apprenant && inscriptionIds.length > 0
      ? await Promise.all([
          prisma.presence.findMany({
            where: { inscriptionId: { in: inscriptionIds } },
            orderBy: { seance: { date: "desc" } },
            take: 5,
            select: {
              statut: true,
              seance: { select: { date: true, matiere: true } },
            },
          }),
          prisma.note.findMany({
            where: {
              inscriptionId: { in: inscriptionIds },
              statut: "NOTEE",
              valeur: { not: null },
            },
            orderBy: { updatedAt: "desc" },
            select: {
              id: true,
              valeur: true,
              updatedAt: true,
              evaluation: {
                select: {
                  intitule: true,
                  bareme: true,
                  date: true,
                  verrouillee: true,
                  matiere: { select: { intitule: true } },
                },
              },
            },
          }),
          prisma.presence.groupBy({
            by: ["statut"],
            where: { inscriptionId: { in: inscriptionIds } },
            _count: { _all: true },
          }),
          prisma.creneau.findMany({
            where: {
              sessionId: { in: sessionIds },
              session: {
                dateDebut: { lte: aujourdhui },
                dateFin: { gte: aujourdhui },
              },
            },
            orderBy: [{ jour: "asc" }, { heureDebut: "asc" }],
            take: 30,
            select: {
              id: true,
              jour: true,
              heureDebut: true,
              heureFin: true,
              matiere: true,
              salle: { select: { nom: true } },
              enseignant: { select: { prenom: true, nom: true } },
              session: {
                select: {
                  nom: true,
                  formation: { select: { intitule: true } },
                },
              },
            },
          }),
          prisma.reclamationNote.findMany({
            where: { inscriptionId: { in: inscriptionIds } },
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              id: true,
              noteId: true,
              statut: true,
              messageEtudiant: true,
              reponseAdministration: true,
              valeurFinale: true,
              createdAt: true,
              clotureeLe: true,
              note: {
                select: {
                  evaluation: {
                    select: {
                      intitule: true,
                      bareme: true,
                      matiere: { select: { intitule: true } },
                    },
                  },
                },
              },
            },
          }),
        ])
      : [[], [], [], [], []];
  const compteursPresence = { PRESENT: 0, ABSENT: 0, RETARD: 0, EXCUSE: 0 };
  for (const repartition of repartitionPresences) {
    compteursPresence[repartition.statut] = repartition._count._all;
  }

  return (
    <main className="min-h-screen bg-surface-100 px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex items-center justify-between border-b border-border pb-5">
          <Link href="/" aria-label="Kalaas, accueil">
            <Logo variante="sombre" taille={32} />
          </Link>
          {userId ? (
            <UserButton />
          ) : (
            <Link href="/" className="text-sm font-medium text-ink-muted hover:text-ink">
              Retour à l&apos;accueil
            </Link>
          )}
        </header>

        {!userId ? (
          <section className="mx-auto mt-12 max-w-xl rounded-xl border border-border bg-surface-200 p-6 sm:mt-20 sm:p-9">
            <div className="flex size-12 items-center justify-center rounded-lg bg-gold-100 text-navy-900">
              <GraduationCap size={24} aria-hidden="true" />
            </div>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              Portail apprenant
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">
              Votre scolarité, à portée de main.
            </h1>
            <p className="mt-3 leading-relaxed text-ink-muted">
              Connectez-vous ou créez votre compte, puis saisissez le code d&apos;activation remis par votre
              établissement.
            </p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <SignInButton mode="modal" forceRedirectUrl="/espace-etudiant">
                <button
                  type="button"
                  className="h-12 cursor-pointer rounded-md bg-navy-900 px-5 font-semibold text-white hover:bg-navy-800"
                >
                  Se connecter
                </button>
              </SignInButton>
              <SignUpButton mode="modal" forceRedirectUrl="/espace-etudiant">
                <button
                  type="button"
                  className="h-12 cursor-pointer rounded-md border border-border px-5 font-semibold text-ink hover:bg-surface-100"
                >
                  Créer mon compte
                </button>
              </SignUpButton>
            </div>
            <p className="mt-5 text-xs leading-relaxed text-ink-muted">
              Vous n&apos;avez pas encore de code ? Demandez-le à l&apos;administration de votre établissement.
            </p>
          </section>
        ) : accesDisponibles.length > 1 && !acces ? (
          <section className="mx-auto mt-12 max-w-xl rounded-xl border border-border bg-surface-200 p-6 sm:mt-20 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              Plusieurs établissements
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">
              Où souhaitez-vous aller ?
            </h1>
            <ul className="mt-6 divide-y divide-border">
              {etablissements.map((etab) => (
                <li key={etab.id}>
                  <Link
                    href={`/espace-etudiant?institut=${encodeURIComponent(etab.id)}`}
                    className="flex items-center justify-between gap-4 py-4 font-medium hover:text-navy-700"
                  >
                    <span>
                      {etab.nom}
                      {etab.ville && <span className="ml-2 text-sm font-normal text-ink-muted">{etab.ville}</span>}
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : accesActif && institut && apprenant ? (
          <StudentDashboard
            prenom={apprenant.prenom}
            nom={apprenant.nom}
            matricule={apprenant.matricule}
            institut={{ nom: institut.nom, ville: institut.ville }}
            inscriptions={apprenant.inscriptions}
            presences={presences}
            compteursPresence={compteursPresence}
            notes={notes}
            reclamations={reclamations}
            creneaux={creneaux}
            changerEtablissement={accesDisponibles.length > 1}
          />
        ) : userId && acces && !acces.actif ? (
          <section className="mx-auto mt-12 max-w-xl rounded-xl border border-border bg-surface-200 p-6 sm:mt-20 sm:p-9">
            <h1 className="text-2xl font-semibold text-navy-900">Accès désactivé</h1>
            <p className="mt-3 leading-relaxed text-ink-muted">
              L&apos;établissement a retiré l&apos;accès à cet espace. Contactez son administration pour le rétablir.
            </p>
          </section>
        ) : userId && acces && (!institut || institut.statut !== "ACTIF" || !apprenant) ? (
          <section className="mx-auto mt-12 max-w-xl rounded-xl border border-border bg-surface-200 p-6 sm:mt-20 sm:p-9">
            <h1 className="text-2xl font-semibold text-navy-900">Espace temporairement indisponible</h1>
            <p className="mt-3 leading-relaxed text-ink-muted">
              L&apos;établissement ne peut pas encore afficher cet espace. Veuillez le contacter pour obtenir de l&apos;aide.
            </p>
          </section>
        ) : (
          <section className="mx-auto mt-12 max-w-xl rounded-xl border border-border bg-surface-200 p-6 sm:mt-20 sm:p-9">
            <div className="flex size-12 items-center justify-center rounded-lg bg-gold-100 text-navy-900">
              <GraduationCap size={24} aria-hidden="true" />
            </div>
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-ink-muted">
              Activation sécurisée
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">
              Accédez à votre espace étudiant.
            </h1>
            <p className="mt-3 leading-relaxed text-ink-muted">
              Saisissez le code individuel remis par votre établissement. Ce code ne peut être utilisé qu&apos;une seule
              fois et expire après 7 jours.
            </p>
            <ActivationForm />
            <p className="mt-5 text-xs leading-relaxed text-ink-muted">
              Un code ne fonctionne plus ? Demandez à l&apos;administration d&apos;en générer un nouveau.
            </p>
          </section>
        )}

        {!accesActif && (
          <footer className="mt-12 border-t border-border pt-5 text-center text-xs text-ink-muted">
            Kalaas · Espace étudiant
          </footer>
        )}
      </div>
    </main>
  );
}
