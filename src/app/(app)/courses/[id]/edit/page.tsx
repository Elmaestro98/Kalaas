import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import ConfirmAction from "@/components/ui/confirm-action";
import { supprimerFormation } from "../../actions";
import CourseEditForm from "./course-edit-form";

type EditCoursePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditCoursePage({ params }: EditCoursePageProps) {
  const { db } = await exigerRole("DIRECTEUR");
  const { id } = await params;

  const [formation, lignes] = await Promise.all([
    db.formation.findFirst({
      where: { id, active: true },
      include: { _count: { select: { sessions: true, matieres: true, unitesEnseignement: true, modulesSante: true } } },
    }),
    db.formation.findMany({
      where: { filiere: { not: null } },
      distinct: ["filiere"],
      select: { filiere: true },
      orderBy: { filiere: "asc" },
    }),
  ]);
  if (!formation) {
    notFound();
  }
  const filieres = lignes.map((l) => l.filiere).filter((f): f is string => Boolean(f));

  const c = formation._count;
  const historique = c.sessions + c.matieres + c.unitesEnseignement + c.modulesSante > 0;

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href={`/courses/${formation.id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {formation.intitule}
      </Link>

      <h1 className="mt-3 mb-6 text-2xl font-semibold lg:text-3xl">Modifier la formation</h1>

      <div className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:p-8">
        <CourseEditForm
          formation={{
            id: formation.id,
            intitule: formation.intitule,
            cycle: formation.cycle,
            filiere: formation.filiere,
            niveau: formation.niveau,
            dureeMois: formation.dureeMois,
            fraisInscription: formation.fraisInscription,
            prixTotal: formation.prixTotal,
            nbMensualites: formation.nbMensualites,
          }}
          filieres={filieres}
        />
      </div>

      <section className="mt-6 rounded-lg border border-danger/30 bg-surface-200 p-5">
        <h2 className="font-semibold">Supprimer la formation</h2>
        <p className="mt-1 mb-4 text-sm text-ink-muted">
          {historique
            ? `Suppression définitive : la formation ET ses ${c.sessions} session(s), toutes leurs inscriptions, échéances, paiements et notes, ainsi que ses ${c.matieres} matière(s), UE et modules seront effacés de la base. Les soldes et la caisse seront recalculés. Action irréversible.`
            : "Cette formation n'a ni session ni programme : elle sera supprimée définitivement."}
        </p>
        <ConfirmAction
          action={supprimerFormation}
          champs={{ id: formation.id }}
          label="Supprimer"
          icone={<Trash2 size={18} aria-hidden="true" />}
          message={
            historique
              ? `Supprimer définitivement « ${formation.intitule} » et tout son historique (sessions, inscriptions, paiements, notes) ? Impossible à annuler.`
              : `Supprimer définitivement « ${formation.intitule} » ?`
          }
          labelConfirmer="Oui, tout supprimer"
        />
      </section>
    </div>
  );
}
