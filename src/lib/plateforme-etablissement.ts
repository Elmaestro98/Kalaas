import "server-only";
import { prisma } from "@/lib/prisma";
import { exigerSuperAdmin } from "@/lib/tenant";

// Fiche d'un établissement vue par le super administrateur (client non filtré : uniquement sous /admin)

export async function chargerEtablissement(id: string) {
  await exigerSuperAdmin();
  const institut = await prisma.institut.findUnique({
    where: { id },
    include: {
      abonnements: { orderBy: [{ fin: "desc" }, { createdAt: "desc" }] },
      membres: {
        orderBy: [{ actif: "desc" }, { role: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          role: true,
          actif: true,
          createdAt: true,
          utilisateur: { select: { id: true, nom: true, email: true } },
        },
      },
    },
  });
  if (!institut) return null;

  const debutMois = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const [apprenants, inscriptionsActives, formations, sessions, encaisseTotal, encaisseMois, activites, journal] =
    await Promise.all([
      prisma.apprenant.count({ where: { institutId: id } }),
      prisma.inscription.count({ where: { institutId: id, statut: "ACTIVE" } }),
      prisma.formation.count({ where: { institutId: id, active: true } }),
      prisma.session.count({ where: { institutId: id, archiveLe: null } }),
      prisma.paiement.aggregate({ where: { institutId: id, annulation: { is: null } }, _sum: { montant: true } }),
      prisma.paiement.aggregate({
        where: { institutId: id, annulation: { is: null }, date: { gte: debutMois } },
        _sum: { montant: true },
      }),
      prisma.activiteJour.groupBy({ by: ["utilisateurId"], where: { institutId: id }, _max: { derniere: true } }),
      prisma.journalAudit.findMany({
        where: { institutId: id },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: { id: true, action: true, entite: true, createdAt: true, auteur: { select: { nom: true } } },
      }),
    ]);

  const derniereParUtilisateur = new Map(activites.map((a) => [a.utilisateurId, a._max.derniere]));
  const derniereActivite = activites.reduce<Date | null>(
    (max, a) => (a._max.derniere && (!max || a._max.derniere > max) ? a._max.derniere : max),
    null,
  );

  return {
    institut,
    abonnement: institut.abonnements[0] ?? null,
    membres: institut.membres.map((m) => ({ ...m, derniere: derniereParUtilisateur.get(m.utilisateur.id) ?? null })),
    chiffres: {
      apprenants,
      inscriptionsActives,
      formations,
      sessions,
      encaisseTotal: encaisseTotal._sum.montant ?? 0,
      encaisseMois: encaisseMois._sum.montant ?? 0,
    },
    derniereActivite,
    journal,
  };
}

export type FicheEtablissement = NonNullable<Awaited<ReturnType<typeof chargerEtablissement>>>;

// Liste filtrée pour la page « Établissements »
export async function listerEtablissements(filtres: { q?: string; statut?: string }) {
  await exigerSuperAdmin();
  const q = filtres.q?.trim();
  const instituts = await prisma.institut.findMany({
    where: {
      ...(filtres.statut === "SUSPENDU" ? { statut: "SUSPENDU" } : {}),
      ...(q
        ? {
            OR: [
              { nom: { contains: q, mode: "insensitive" } },
              { ville: { contains: q, mode: "insensitive" } },
              { membres: { some: { utilisateur: { email: { contains: q, mode: "insensitive" } } } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      abonnements: { orderBy: [{ fin: "desc" }, { createdAt: "desc" }], take: 1 },
      membres: {
        where: { actif: true },
        select: { role: true, utilisateur: { select: { nom: true, email: true } } },
      },
      _count: { select: { apprenants: true } },
    },
  });

  const maintenant = new Date();
  const lignes = instituts.map((i) => {
    const abonnement = i.abonnements[0] ?? null;
    // Un abonnement dont la date de fin est passée est affiché comme expiré, même si son statut n'a pas été mis à jour
    const statut = !abonnement ? "AUCUN" : abonnement.fin < maintenant && abonnement.statut !== "ANNULE" ? "EXPIRE" : abonnement.statut;
    return {
      id: i.id,
      nom: i.nom,
      ville: i.ville,
      type: i.typeEtablissement,
      creeLe: i.createdAt,
      suspendu: i.statut === "SUSPENDU",
      directeur: i.membres.find((m) => m.role === "DIRECTEUR" || m.role === "DIRECTEUR_GENERAL")?.utilisateur ?? null,
      membres: i.membres.length,
      apprenants: i._count.apprenants,
      abonnement,
      statut,
    };
  });
  const filtre = filtres.statut && filtres.statut !== "SUSPENDU" ? filtres.statut : null;
  return filtre ? lignes.filter((l) => l.statut === filtre) : lignes;
}

// Dernière prolongation de l'abonnement en cours qui n'a pas encore été annulée (null s'il n'y en a pas).
// Une annulation est notée « ADMIN_PROLONGATION_ANNULEE » avec l'id de la prolongation annulée.
export async function derniereProlongation(institutId: string) {
  await exigerSuperAdmin();
  const abonnement = await prisma.abonnement.findFirst({
    where: { institutId },
    orderBy: [{ fin: "desc" }, { createdAt: "desc" }],
  });
  if (!abonnement) return null;
  const [prolongations, annulations] = await Promise.all([
    prisma.journalAudit.findMany({
      where: { institutId, action: "ADMIN_ABONNEMENT_PROLONGE", entiteId: abonnement.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, avant: true, apres: true, createdAt: true },
    }),
    prisma.journalAudit.findMany({
      where: { institutId, action: "ADMIN_PROLONGATION_ANNULEE", entiteId: abonnement.id },
      select: { apres: true },
    }),
  ]);
  const annulees = new Set(annulations.map((a) => (a.apres as { journalId?: string } | null)?.journalId));
  const derniere = prolongations.find((p) => !annulees.has(p.id));
  if (!derniere) return null;
  const avant = derniere.avant as { statut: string; fin: string } | null;
  const apres = derniere.apres as { fin: string; duree?: number; unite?: string; mois?: number };
  return {
    journalId: derniere.id,
    abonnement,
    le: derniere.createdAt,
    duree: apres.duree ?? apres.mois ?? null,
    unite: apres.unite ?? "mois",
    finApres: new Date(apres.fin),
    avant: avant ? { statut: avant.statut, fin: new Date(avant.fin) } : null, // null : l'abonnement a été créé par la prolongation
  };
}
