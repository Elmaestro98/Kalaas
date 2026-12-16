import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PROJETS } from "@/lib/roles";
import { jourIso, membresResponsables } from "@/lib/projets";
import ConfirmAction from "@/components/ui/confirm-action";
import ProjectForm from "../../project-form";
import { supprimerProjet } from "../../actions";

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await exigerRole(...PROJETS);
  const { id } = await params;
  const [projet, membres] = await Promise.all([
    db.projet.findFirst({ where: { id }, include: { _count: { select: { taches: true } } } }),
    membresResponsables(db),
  ]);
  if (!projet) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/projects/${projet.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        {projet.titre}
      </Link>
      <h1 className="mt-3 mb-6 text-2xl font-semibold lg:text-3xl">Modifier le projet</h1>
      <div className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:p-8">
        <ProjectForm
          membres={membres}
          valeurs={{
            id: projet.id,
            titre: projet.titre,
            objectif: projet.objectif ?? "",
            responsableId: projet.responsableId ?? "",
            debut: jourIso(projet.debut),
            fin: jourIso(projet.fin),
            statut: projet.statut,
            avancement: projet.avancement,
            budgetPrevu: projet.budgetPrevu,
            budgetDepense: projet.budgetDepense,
          }}
        />
      </div>

      <section className="mt-6 rounded-lg border border-danger/30 bg-surface-200 p-5">
        <h2 className="font-semibold">Supprimer le projet</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          Le projet et ses {projet._count.taches} tâche(s) seront supprimés définitivement.
        </p>
        <ConfirmAction
          action={supprimerProjet}
          champs={{ id: projet.id }}
          label="Supprimer"
          icone={<Trash2 size={18} aria-hidden="true" />}
          message={`Supprimer définitivement « ${projet.titre} » et ses tâches ?`}
          labelConfirmer="Oui, supprimer"
        />
      </section>
    </div>
  );
}
