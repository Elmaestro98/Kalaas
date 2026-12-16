import Link from "next/link";
import { Trash2 } from "lucide-react";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";
import { dateDuJour } from "@/lib/echeancier";
import { formatDate } from "@/lib/format";
import { APPRECIATION } from "@/lib/pedagogie";
import Badge from "@/components/ui/badge";
import ConfirmAction from "@/components/ui/confirm-action";
import { classeChamp } from "@/components/ui/field";
import { supprimerVisite } from "../actions";
import VisitForm from "./visit-form";

// Visites de classe : comptes rendus par professeur
export default async function VisitsPage({ searchParams }: { searchParams: Promise<{ professeur?: string }> }) {
  const { db } = await exigerRole(...PEDAGOGIE);
  const { professeur = "" } = await searchParams;
  const aujourdhui = dateDuJour();

  const [visites, enseignants, sessions, matieres] = await Promise.all([
    db.visiteClasse.findMany({
      where: professeur ? { enseignantId: professeur } : {},
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        enseignant: { select: { prenom: true, nom: true } },
        session: { select: { nom: true } },
        matiere: { select: { intitule: true } },
        realiseePar: { select: { utilisateur: { select: { nom: true } } } },
      },
    }),
    db.enseignant.findMany({ where: { actif: true }, orderBy: [{ nom: "asc" }, { prenom: "asc" }], select: { id: true, prenom: true, nom: true } }),
    db.session.findMany({
      where: { archiveLe: null, dateFin: { gte: aujourdhui } },
      orderBy: { nom: "asc" },
      select: { id: true, nom: true },
    }),
    db.matiere.findMany({
      where: { active: true },
      orderBy: { intitule: "asc" },
      select: { id: true, intitule: true, formation: { select: { intitule: true } } },
    }),
  ]);

  // Professeurs jamais visités (parmi les actifs)
  const visites12mois = await db.visiteClasse.findMany({
    where: { date: { gte: new Date(aujourdhui.getTime() - 365 * 86_400_000) } },
    distinct: ["enseignantId"],
    select: { enseignantId: true },
  });
  const visitesRecentes = new Set(visites12mois.map((v) => v.enseignantId));
  const jamaisVisites = enseignants.filter((e) => !visitesRecentes.has(e.id));

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-semibold lg:text-3xl">Visites de classe</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Comptes rendus de visite · {jamaisVisites.length} professeur{jamaisVisites.length > 1 ? "s" : ""} non visité
        {jamaisVisites.length > 1 ? "s" : ""} depuis un an
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section>
          <form className="flex flex-wrap items-center gap-2">
            <label htmlFor="professeur" className="text-sm font-medium">
              Professeur
            </label>
            <select id="professeur" name="professeur" defaultValue={professeur} className={`${classeChamp()} w-64`}>
              <option value="">Tous</option>
              {enseignants.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.prenom} {e.nom}
                </option>
              ))}
            </select>
            <button type="submit" className="h-11 cursor-pointer rounded-md border border-border bg-surface-200 px-3 text-sm hover:bg-surface-100">
              Afficher
            </button>
            {professeur && (
              <Link href="/pedagogy/visits" className="text-sm text-ink-muted underline">
                Tout voir
              </Link>
            )}
          </form>

          {visites.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border bg-surface-200 px-4 py-10 text-center text-sm text-ink-muted">
              Aucun compte rendu de visite pour l&apos;instant.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {visites.map((v) => (
                <li key={v.id} className="rounded-lg border border-border bg-surface-200 p-4 shadow-[var(--shadow-card)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {v.enseignant.prenom} {v.enseignant.nom}
                    </span>
                    <Badge ton={APPRECIATION[v.appreciation].ton}>{APPRECIATION[v.appreciation].label}</Badge>
                    <span className="ml-auto text-xs text-ink-muted tabular-nums">{formatDate(v.date)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {[v.matiere?.intitule, v.session?.nom].filter(Boolean).join(" · ") || "Classe non précisée"}
                    {v.realiseePar && ` · visite de ${v.realiseePar.utilisateur.nom}`}
                  </p>
                  {v.pointsForts && (
                    <p className="mt-2 text-sm">
                      <span className="font-medium text-success">Points forts : </span>
                      <span className="whitespace-pre-line">{v.pointsForts}</span>
                    </p>
                  )}
                  {v.axesAmelioration && (
                    <p className="mt-1 text-sm">
                      <span className="font-medium text-warning">Axes d&apos;amélioration : </span>
                      <span className="whitespace-pre-line">{v.axesAmelioration}</span>
                    </p>
                  )}
                  <div className="mt-2">
                    <ConfirmAction
                      action={supprimerVisite}
                      champs={{ id: v.id }}
                      label="Supprimer"
                      icone={<Trash2 size={14} aria-hidden="true" />}
                      message="Supprimer ce compte rendu de visite ?"
                      labelConfirmer="Oui, supprimer"
                      taille="petite"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {jamaisVisites.length > 0 && !professeur && (
            <section className="mt-6 rounded-lg border border-border bg-surface-200 p-4">
              <h2 className="text-sm font-semibold">Pas encore visités (12 derniers mois)</h2>
              <p className="mt-1 text-sm text-ink-muted">{jamaisVisites.map((e) => `${e.prenom} ${e.nom}`).join(", ")}</p>
            </section>
          )}
        </section>

        <aside className="rounded-lg border border-border bg-surface-200 p-5 shadow-[var(--shadow-card)] lg:sticky lg:top-24">
          <h2 className="mb-3 font-semibold">Nouveau compte rendu</h2>
          <VisitForm
            enseignants={enseignants.map((e) => ({ id: e.id, nom: `${e.prenom} ${e.nom}` }))}
            sessions={sessions.map((s) => ({ id: s.id, nom: s.nom }))}
            matieres={matieres.map((m) => ({ id: m.id, nom: `${m.intitule} · ${m.formation.intitule}` }))}
            jour={aujourdhui.toISOString().slice(0, 10)}
          />
        </aside>
      </div>
    </div>
  );
}
