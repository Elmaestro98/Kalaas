import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { SCOLARITE } from "@/lib/roles";
import { vocabulaire } from "@/lib/etablissement";
import ConfirmAction from "@/components/ui/confirm-action";
import { supprimerApprenant } from "../student-actions";
import StudentEditForm from "./student-edit-form";

type EditStudentPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditStudentPage({ params }: EditStudentPageProps) {
  const { institut, membre, db } = await exigerRole(...SCOLARITE);
  const mots = vocabulaire(institut.typeEtablissement);
  const { id } = await params;

  const apprenant = await db.apprenant.findFirst({
    where: { id, archiveLe: null },
    include: {
      _count: { select: { inscriptions: true, paiements: true } },
      inscriptions: { where: { statut: "ACTIVE" }, select: { id: true } },
    },
  });
  if (!apprenant) {
    notFound();
  }

  const historique = apprenant._count.inscriptions + apprenant._count.paiements > 0;
  const actives = apprenant.inscriptions.length;
  const nom = `${apprenant.prenom} ${apprenant.nom}`;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href={`/students/${apprenant.id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {nom}
      </Link>

      <h1 className="mt-3 text-2xl font-semibold lg:text-3xl">Modifier la fiche</h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">
        {apprenant.matricule ? `Matricule ${apprenant.matricule} · ` : ""}le matricule et les inscriptions ne changent
        pas.
      </p>

      <div className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:p-8">
        <StudentEditForm
          parentContact={mots.parentContact}
          apprenant={{
            id: apprenant.id,
            prenom: apprenant.prenom,
            nom: apprenant.nom,
            telephone: apprenant.telephone ?? "",
            email: apprenant.email ?? "",
            dateNaissance: apprenant.dateNaissance ? apprenant.dateNaissance.toISOString().slice(0, 10) : "",
            lieuNaissance: apprenant.lieuNaissance ?? "",
            sexe: apprenant.sexe ?? "",
            diplomeAcces: apprenant.diplomeAcces ?? "",
            pieceIdentite: apprenant.pieceIdentite ?? "",
            tuteurNom: apprenant.tuteurNom ?? "",
            tuteurTelephone: apprenant.tuteurTelephone ?? "",
          }}
        />
      </div>

      {membre.role === "DIRECTEUR" && (
        <section className="mt-6 rounded-lg border border-danger/30 bg-surface-200 p-5">
          <h2 className="font-semibold">Supprimer la fiche</h2>
          <p className="mt-1 mb-4 text-sm text-ink-muted">
            {historique
              ? `Suppression définitive : la fiche ET ses ${apprenant._count.inscriptions} inscription(s) (${actives} active(s)), ses ${apprenant._count.paiements} paiement(s), ses échéances, notes et présences seront effacés de la base. La caisse et les rapports seront recalculés. Action irréversible.`
              : "Cette fiche n'a ni inscription ni paiement : elle sera supprimée définitivement."}
          </p>
          <ConfirmAction
            action={supprimerApprenant}
            champs={{ id: apprenant.id }}
            label="Supprimer"
            icone={<Trash2 size={18} aria-hidden="true" />}
            message={
              historique
                ? `Supprimer définitivement ${nom} et tout son historique (inscriptions, paiements, notes) ? Impossible à annuler.`
                : `Supprimer définitivement la fiche de ${nom} ?`
            }
            labelConfirmer="Oui, tout supprimer"
          />
        </section>
      )}
    </div>
  );
}
