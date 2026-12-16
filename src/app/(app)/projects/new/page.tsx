import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PROJETS } from "@/lib/roles";
import { membresResponsables } from "@/lib/projets";
import ProjectForm from "../project-form";

export default async function NewProjectPage() {
  const { membre, db } = await exigerRole(...PROJETS);
  const membres = await membresResponsables(db);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />
        Projets
      </Link>
      <h1 className="mt-3 mb-6 text-2xl font-semibold lg:text-3xl">Nouveau projet</h1>
      <div className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:p-8">
        {/* Par défaut, la personne qui crée le projet en est responsable */}
        <ProjectForm
          membres={membres}
          valeurs={{
            titre: "",
            objectif: "",
            responsableId: membre.id,
            debut: new Date().toISOString().slice(0, 10),
            fin: "",
            statut: "A_LANCER",
            avancement: 0,
            budgetPrevu: 0,
            budgetDepense: 0,
          }}
        />
      </div>
    </div>
  );
}
