import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { estScolaire } from "@/lib/lmd";
import ConfirmAction from "@/components/ui/confirm-action";
import { supprimerSession } from "../../actions";
import SessionEditForm from "./session-edit-form";

type EditSessionPageProps = {
  params: Promise<{ id: string }>;
};

const jour = (d: Date) => d.toISOString().slice(0, 10);

export default async function EditSessionPage({ params }: EditSessionPageProps) {
  const { db } = await exigerRole("DIRECTEUR");
  const { id } = await params;

  const [session, membres] = await Promise.all([
    db.session.findFirst({
      where: { id, archiveLe: null },
      include: {
        formation: { select: { intitule: true, cycle: true } },
        anneeAcademique: { select: { libelle: true } },
        _count: {
          select: {
            inscriptions: true,
            seances: true,
            pointages: true,
            creneaux: true,
            affectations: true,
            evaluations: true,
          },
        },
      },
    }),
    db.membre.findMany({
      where: { actif: true, role: { in: ["FORMATEUR", "DIRECTEUR"] } },
      include: { utilisateur: { select: { nom: true } } },
    }),
  ]);
  if (!session) {
    notFound();
  }

  const actifs = await db.inscription.count({ where: { sessionId: session.id, statut: "ACTIVE" } });
  const historique = Object.values(session._count).some((n) => n > 0);
  const classe = estScolaire(session.formation.cycle);
  const mot = classe ? "classe" : "session";

  const formateurs = membres
    .map((m) => ({ id: m.id, nom: m.utilisateur.nom }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/courses" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        Formations
      </Link>

      <h1 className="mt-3 text-2xl font-semibold lg:text-3xl">Modifier la {mot}</h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">
        {session.formation.intitule}
        {session.anneeAcademique && <> · {session.anneeAcademique.libelle}</>} — la formation et l&apos;année ne se
        modifient pas.
      </p>

      <div className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:p-8">
        <SessionEditForm
          session={{
            id: session.id,
            nom: session.nom,
            dateDebut: jour(session.dateDebut),
            dateFin: jour(session.dateFin),
            horaires: session.horaires ?? "",
            capacite: session.capacite,
            formateurId: session.formateurId ?? "",
          }}
          formateurs={formateurs}
          libelleFormateur={classe ? "Professeur principal" : "Formateur"}
        />
      </div>

      <section className="mt-6 rounded-lg border border-danger/30 bg-surface-200 p-5">
        <h2 className="font-semibold">Supprimer la {mot}</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          {historique
            ? `Suppression définitive : la ${mot} ET ses ${session._count.inscriptions} inscription(s) (${actifs} active(s)), leurs échéances, paiements, notes, appels et l'emploi du temps seront effacés de la base. Les soldes et la caisse seront recalculés. Action irréversible.`
            : `Cette ${mot} est vide : elle sera supprimée définitivement.`}
        </p>
        <ConfirmAction
          action={supprimerSession}
          champs={{ id: session.id }}
          label="Supprimer"
          icone={<Trash2 size={18} aria-hidden="true" />}
          message={
            historique
              ? `Supprimer définitivement « ${session.nom} » et tout son historique (inscriptions, paiements, notes) ? Impossible à annuler.`
              : `Supprimer définitivement « ${session.nom} » ?`
          }
          labelConfirmer="Oui, tout supprimer"
        />
      </section>
    </div>
  );
}
