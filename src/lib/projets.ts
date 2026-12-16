import "server-only";
import type { StatutProjet } from "@prisma/client";
import type { TonBadge } from "@/components/ui/badge";
import { LIBELLES_ROLES } from "@/lib/roles";
import type { exigerRole } from "@/lib/tenant";

type Db = Awaited<ReturnType<typeof exigerRole>>["db"];

export const STATUT_PROJET: Record<StatutProjet, { label: string; ton: TonBadge }> = {
  A_LANCER: { label: "À lancer", ton: "neutral" },
  EN_COURS: { label: "En cours", ton: "info" },
  EN_PAUSE: { label: "En pause", ton: "warning" },
  TERMINE: { label: "Terminé", ton: "success" },
};

// Membres actifs pouvant être responsables d'un projet ou d'une tâche
export async function membresResponsables(db: Db) {
  const membres = await db.membre.findMany({
    where: { actif: true },
    select: { id: true, role: true, utilisateur: { select: { nom: true } } },
    orderBy: { utilisateur: { nom: "asc" } },
  });
  return membres.map((m) => ({ id: m.id, nom: m.utilisateur.nom, role: LIBELLES_ROLES[m.role] }));
}

// Un projet est « en retard » si sa date de fin est passée et qu'il n'est pas terminé
export const enRetard = (p: { fin: Date | null; statut: StatutProjet }, aujourdhui: Date) =>
  Boolean(p.fin && p.fin < aujourdhui && p.statut !== "TERMINE");

export const jourIso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

// Dépenses rattachées à chaque projet (validées et non annulées), en FCFA
export async function depensesParProjet(db: Db, projetIds?: string[]): Promise<Map<string, number>> {
  const lignes = await db.depense.groupBy({
    by: ["projetId"],
    where: {
      projetId: projetIds ? { in: projetIds } : { not: null },
      annuleeLe: null,
      statutValidation: "VALIDEE",
    },
    _sum: { montant: true },
  });
  return new Map(lignes.filter((l) => l.projetId).map((l) => [l.projetId as string, l._sum.montant ?? 0]));
}

// Budget dépensé d'un projet = montant saisi à la main (dépenses hors Kalaas) + dépenses rattachées
export const depenseTotale = (p: { id: string; budgetDepense: number }, rattachees: Map<string, number>) =>
  p.budgetDepense + (rattachees.get(p.id) ?? 0);
