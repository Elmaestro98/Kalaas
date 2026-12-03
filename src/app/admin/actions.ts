"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { exigerSuperAdmin } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import type { EtatAction } from "@/lib/etat-action";

// Actions du super administrateur sur un établissement client.
// Chacune est notée dans le journal d'audit de l'établissement (auteur = le super administrateur).

function rafraichir(institutId: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/establishments");
  revalidatePath(`/admin/establishments/${institutId}`);
}

// ─── Abonnement : créer ou mettre à jour (offre, statut, dates) ───

const schemaAbonnement = z
  .object({
    institutId: z.string().min(1),
    offre: z.enum(["ESSENTIEL", "PRO", "PREMIUM", "CAMPUS"]),
    statut: z.enum(["ESSAI", "ACTIF", "EXPIRE", "ANNULE"]),
    debut: z.coerce.date({ message: "Date de début invalide." }),
    fin: z.coerce.date({ message: "Date de fin invalide." }),
  })
  .refine((d) => d.fin > d.debut, { message: "La date de fin doit être après la date de début.", path: ["fin"] });

export async function enregistrerAbonnement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const resultat = schemaAbonnement.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0].message };
  }
  const { institutId, offre, statut, debut, fin } = resultat.data;
  const institut = await prisma.institut.findUnique({
    where: { id: institutId },
    include: { abonnements: { orderBy: [{ fin: "desc" }, { createdAt: "desc" }], take: 1 } },
  });
  if (!institut) {
    return { erreur: "Établissement introuvable." };
  }
  const actuel = institut.abonnements[0];

  await prisma.$transaction(async (tx) => {
    // Même offre : on met à jour la ligne en cours ; offre différente : nouvelle ligne (l'historique est gardé)
    if (actuel && actuel.offre === offre) {
      await tx.abonnement.update({ where: { id: actuel.id }, data: { statut, debut, fin } });
    } else {
      if (actuel && (actuel.statut === "ACTIF" || actuel.statut === "ESSAI")) {
        await tx.abonnement.update({ where: { id: actuel.id }, data: { statut: "ANNULE" } });
      }
      await tx.abonnement.create({ data: { institutId, offre, statut, debut, fin } });
    }
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: "ADMIN_ABONNEMENT_MODIFIE",
      entite: "Abonnement",
      entiteId: actuel?.id ?? "nouveau",
      avant: actuel ? { offre: actuel.offre, statut: actuel.statut, fin: actuel.fin.toISOString() } : undefined,
      apres: { offre, statut, debut: debut.toISOString(), fin: fin.toISOString() },
    });
  });

  rafraichir(institutId);
  return { erreur: null };
}

// ─── Prolonger l'abonnement en cours de N mois (et le passer en « Actif ») ───

export async function prolongerAbonnement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const institutId = String(formData.get("institutId") ?? "");
  const mois = Number(formData.get("mois"));
  if (![1, 3, 6, 12].includes(mois)) {
    return { erreur: "Durée invalide." };
  }
  const actuel = await prisma.abonnement.findFirst({
    where: { institutId },
    orderBy: [{ fin: "desc" }, { createdAt: "desc" }],
  });
  if (!actuel) {
    return { erreur: "Aucun abonnement à prolonger : créez-en un d'abord." };
  }

  // On repart de la date de fin si elle est à venir, sinon d'aujourd'hui (pas de mois « perdus »)
  const depart = actuel.fin > new Date() ? actuel.fin : new Date();
  const fin = new Date(depart);
  fin.setMonth(fin.getMonth() + mois);

  await prisma.$transaction(async (tx) => {
    await tx.abonnement.update({ where: { id: actuel.id }, data: { fin, statut: "ACTIF" } });
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: "ADMIN_ABONNEMENT_PROLONGE",
      entite: "Abonnement",
      entiteId: actuel.id,
      avant: { statut: actuel.statut, fin: actuel.fin.toISOString() },
      apres: { statut: "ACTIF", fin: fin.toISOString(), mois },
    });
  });

  rafraichir(institutId);
  return { erreur: null };
}

// ─── Suspendre / réactiver un établissement ───
// Suspendu : plus personne de l'établissement ne peut ouvrir Kalaas. Aucune donnée n'est effacée.

export async function suspendreEtablissement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  return changerStatut(formData, "SUSPENDU");
}

export async function reactiverEtablissement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  return changerStatut(formData, "ACTIF");
}

async function changerStatut(formData: FormData, statut: "ACTIF" | "SUSPENDU"): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const institutId = String(formData.get("institutId") ?? "");
  const institut = await prisma.institut.findUnique({ where: { id: institutId }, select: { id: true, statut: true, nom: true } });
  if (!institut) {
    return { erreur: "Établissement introuvable." };
  }
  if (institut.statut === statut) {
    return { erreur: statut === "SUSPENDU" ? "Déjà suspendu." : "Déjà actif." };
  }
  await prisma.$transaction(async (tx) => {
    await tx.institut.update({ where: { id: institutId }, data: { statut } });
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: statut === "SUSPENDU" ? "ADMIN_ETABLISSEMENT_SUSPENDU" : "ADMIN_ETABLISSEMENT_REACTIVE",
      entite: "Institut",
      entiteId: institutId,
      avant: { statut: institut.statut },
      apres: { statut },
    });
  });
  rafraichir(institutId);
  return { erreur: null };
}

// ─── Activer / désactiver l'accès d'un membre de l'équipe ───

export async function basculerMembre(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const membre = await prisma.membre.findUnique({
    where: { id: String(formData.get("membreId") ?? "") },
    select: { id: true, actif: true, role: true, institutId: true, utilisateur: { select: { nom: true } } },
  });
  if (!membre) {
    return { erreur: "Membre introuvable." };
  }
  // Jamais d'établissement sans directeur actif : il ne pourrait plus être géré
  if (membre.actif && membre.role === "DIRECTEUR") {
    const autres = await prisma.membre.count({
      where: { institutId: membre.institutId, role: "DIRECTEUR", actif: true, id: { not: membre.id } },
    });
    if (autres === 0) {
      return { erreur: "C'est le seul directeur actif : l'établissement ne pourrait plus être géré." };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.membre.update({ where: { id: membre.id }, data: { actif: !membre.actif } });
    await tracer(tx, {
      institutId: membre.institutId,
      auteurId: admin.id,
      action: membre.actif ? "ADMIN_MEMBRE_DESACTIVE" : "ADMIN_MEMBRE_REACTIVE",
      entite: "Membre",
      entiteId: membre.id,
      avant: { nom: membre.utilisateur.nom, role: membre.role, actif: membre.actif },
    });
  });
  rafraichir(membre.institutId);
  return { erreur: null };
}
