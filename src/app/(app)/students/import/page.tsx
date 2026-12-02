import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { dateDuJour } from "@/lib/echeancier";
import ImportWizard from "./import-wizard";
import SessionImport from "./session-import";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { db, membre } = await exigerRole("DIRECTEUR", "CAISSIER");
  const directeur = membre.role === "DIRECTEUR";
  const aujourdhui = dateDuJour();
  // Onglet « Sessions » : réservé à la direction (seule à pouvoir ouvrir des sessions)
  const ongletSessions = directeur && (await searchParams).type === "sessions";

  // La direction voit aussi les classes terminées, pour reprendre l'historique d'une année passée
  const sessions = await db.session.findMany({
    where: {
      archiveLe: null,
      formation: { active: true },
      ...(directeur ? {} : { dateFin: { gte: aujourdhui } }),
    },
    orderBy: { dateDebut: "asc" },
    include: {
      formation: { select: { intitule: true } },
      anneeAcademique: { select: { libelle: true } },
    },
  });

  const classes = sessions.map((s) => {
    const historique = s.dateFin < aujourdhui;
    const groupe = s.anneeAcademique ? `Année ${s.anneeAcademique.libelle}` : "Formations courtes";
    return {
      id: s.id,
      label: `${s.formation.intitule} · ${s.nom}`,
      groupe: historique ? `${groupe} · terminées (historique)` : groupe,
      historique,
    };
  });
  // Classes en cours d'abord, historique ensuite
  classes.sort((a, b) => Number(a.historique) - Number(b.historique));

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href="/students"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Apprenants
      </Link>
      <h1 className="mt-3 text-2xl font-semibold lg:text-3xl">
        {ongletSessions ? "Importer des sessions" : "Importer des apprenants"}
      </h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">
        Reprenez vos listes Excel existantes : Kalaas vérifie chaque ligne avant d&apos;enregistrer quoi que ce soit.
      </p>

      {directeur && (
        <nav aria-label="Que voulez-vous importer ?" className="mb-6 flex gap-2 border-b border-border">
          {[
            { href: "/students/import", label: "Apprenants", actif: !ongletSessions },
            { href: "/students/import?type=sessions", label: "Sessions", actif: ongletSessions },
          ].map((o) => (
            <Link
              key={o.href}
              href={o.href}
              aria-current={o.actif ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                o.actif ? "border-gold-500 text-ink" : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {o.label}
            </Link>
          ))}
        </nav>
      )}

      {ongletSessions ? <SessionImport /> : <ImportWizard classes={classes} />}
    </div>
  );
}
