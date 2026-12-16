"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { exigerSuperAdmin } from "@/lib/tenant";
import { tracer } from "@/lib/audit";
import type { EtatAction } from "@/lib/etat-action";
import { derniereProlongation } from "@/lib/plateforme-etablissement";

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
    // Vide = tarif de l'offre
    montantMensuel: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s/g, ""))
      .refine((v) => v === "" || /^\d{1,9}$/.test(v), "Prix mensuel invalide : un nombre entier de FCFA.")
      .transform((v) => (v === "" ? null : Number(v)))
      .optional(),
  })
  .refine((d) => d.fin > d.debut, { message: "La date de fin doit être après la date de début.", path: ["fin"] });

export async function enregistrerAbonnement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const resultat = schemaAbonnement.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0].message };
  }
  const { institutId, offre, statut, debut, fin } = resultat.data;
  const montantMensuel = resultat.data.montantMensuel ?? null;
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
      await tx.abonnement.update({ where: { id: actuel.id }, data: { statut, debut, fin, montantMensuel } });
    } else {
      if (actuel && (actuel.statut === "ACTIF" || actuel.statut === "ESSAI")) {
        await tx.abonnement.update({ where: { id: actuel.id }, data: { statut: "ANNULE" } });
      }
      await tx.abonnement.create({ data: { institutId, offre, statut, debut, fin, montantMensuel } });
    }
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: "ADMIN_ABONNEMENT_MODIFIE",
      entite: "Abonnement",
      entiteId: actuel?.id ?? "nouveau",
      avant: actuel ? { offre: actuel.offre, statut: actuel.statut, fin: actuel.fin.toISOString() } : undefined,
      apres: { offre, statut, debut: debut.toISOString(), fin: fin.toISOString(), montantMensuel },
    });
  });

  rafraichir(institutId);
  return { erreur: null };
}

// ─── Prolonger l'abonnement d'une durée au choix (jours ou mois) et le passer en « Actif » ───
// Sans abonnement : on en crée un (offre Essentiel) qui commence aujourd'hui.

export async function prolongerAbonnement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const institutId = String(formData.get("institutId") ?? "");
  // Les boutons rapides envoient « mois » ; la durée libre envoie « duree » + « unite »
  const rapide = formData.get("mois");
  const duree = Number(rapide ?? formData.get("duree"));
  const unite = rapide ? "mois" : String(formData.get("unite") ?? "mois");
  const max = unite === "jours" ? 730 : 36;
  if (!Number.isInteger(duree) || duree < 1 || duree > max || (unite !== "jours" && unite !== "mois")) {
    return { erreur: `Durée invalide : entre 1 et ${max} ${unite === "jours" ? "jours" : "mois"}.` };
  }
  const institut = await prisma.institut.findUnique({ where: { id: institutId }, select: { id: true } });
  if (!institut) {
    return { erreur: "Établissement introuvable." };
  }
  const actuel = await prisma.abonnement.findFirst({
    where: { institutId },
    orderBy: [{ fin: "desc" }, { createdAt: "desc" }],
  });

  const maintenant = new Date();

  // « Retirer » : on enlève la durée à la date de fin actuelle (correction d'une prolongation en excès)
  if (formData.get("sens") === "moins") {
    if (!actuel) {
      return { erreur: "Aucun abonnement : rien à retirer." };
    }
    const fin = new Date(actuel.fin);
    if (unite === "jours") fin.setDate(fin.getDate() - duree);
    else fin.setMonth(fin.getMonth() - duree);
    if (fin <= actuel.debut) {
      return { erreur: "Impossible : la date de fin passerait avant le début de l'abonnement." };
    }
    // Fin désormais passée : l'abonnement devient « Expiré »
    const statut = fin < maintenant && actuel.statut !== "ANNULE" ? "EXPIRE" : actuel.statut;
    await prisma.$transaction(async (tx) => {
      await tx.abonnement.update({ where: { id: actuel.id }, data: { fin, statut } });
      await tracer(tx, {
        institutId,
        auteurId: admin.id,
        action: "ADMIN_ABONNEMENT_REDUIT",
        entite: "Abonnement",
        entiteId: actuel.id,
        avant: { statut: actuel.statut, fin: actuel.fin.toISOString() },
        apres: { statut, fin: fin.toISOString(), duree, unite },
      });
    });
    rafraichir(institutId);
    return { erreur: null };
  }

  // Prolonger : on repart de la date de fin si elle est à venir, sinon d'aujourd'hui (pas de jours « perdus »)
  const depart = actuel && actuel.fin > maintenant ? actuel.fin : maintenant;
  const fin = new Date(depart);
  if (unite === "jours") fin.setDate(fin.getDate() + duree);
  else fin.setMonth(fin.getMonth() + duree);

  await prisma.$transaction(async (tx) => {
    const abonnement = actuel
      ? await tx.abonnement.update({ where: { id: actuel.id }, data: { fin, statut: "ACTIF" } })
      : await tx.abonnement.create({ data: { institutId, offre: "ESSENTIEL", statut: "ACTIF", debut: maintenant, fin } });
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: "ADMIN_ABONNEMENT_PROLONGE",
      entite: "Abonnement",
      entiteId: abonnement.id,
      avant: actuel ? { statut: actuel.statut, fin: actuel.fin.toISOString() } : undefined,
      apres: { statut: "ACTIF", fin: fin.toISOString(), duree, unite },
    });
  });

  rafraichir(institutId);
  return { erreur: null };
}

// ─── Annuler la dernière prolongation (en cas de prolongation en excès) ───
// Remet la date de fin et le statut d'avant ; si la prolongation avait créé l'abonnement, il est supprimé.
// Plusieurs clics successifs remontent les prolongations une à une.

export async function annulerDerniereProlongation(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const institutId = String(formData.get("institutId") ?? "");
  const p = await derniereProlongation(institutId);
  if (!p) {
    return { erreur: "Aucune prolongation à annuler." };
  }
  // L'abonnement a été modifié autrement depuis (date changée à la main) : on ne devine pas, on laisse corriger à la main
  if (p.abonnement.fin.getTime() !== p.finApres.getTime()) {
    return {
      erreur: "La date de fin a été modifiée depuis cette prolongation : corrigez-la directement dans le champ « Fin » ou avec « Retirer ».",
    };
  }

  await prisma.$transaction(async (tx) => {
    if (p.avant) {
      await tx.abonnement.update({
        where: { id: p.abonnement.id },
        data: {
          fin: p.avant.fin,
          statut: p.avant.statut as "ESSAI" | "ACTIF" | "EXPIRE" | "ANNULE",
        },
      });
    } else {
      await tx.abonnement.delete({ where: { id: p.abonnement.id } });
    }
    await tracer(tx, {
      institutId,
      auteurId: admin.id,
      action: "ADMIN_PROLONGATION_ANNULEE",
      entite: "Abonnement",
      entiteId: p.abonnement.id,
      avant: { statut: p.abonnement.statut, fin: p.abonnement.fin.toISOString() },
      apres: {
        journalId: p.journalId,
        ...(p.avant ? { statut: p.avant.statut, fin: p.avant.fin.toISOString() } : { abonnementSupprime: true }),
      },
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
  if (membre.actif && (membre.role === "DIRECTEUR" || membre.role === "DIRECTEUR_GENERAL")) {
    const autres = await prisma.membre.count({
      where: { institutId: membre.institutId, role: { in: ["DIRECTEUR", "DIRECTEUR_GENERAL"] }, actif: true, id: { not: membre.id } },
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

// ─── Noter une relance (WhatsApp ou e-mail) envoyée à un établissement ───
// Sert à afficher « Relancé il y a 2 j » dans la boîte « À traiter » et à ne pas relancer deux fois.

export async function noterRelance(institutId: string, canal: "WHATSAPP" | "EMAIL", motif: string): Promise<void> {
  const admin = await exigerSuperAdmin();
  if (canal !== "WHATSAPP" && canal !== "EMAIL") return;
  const institut = await prisma.institut.findUnique({ where: { id: institutId }, select: { id: true } });
  if (!institut) return;
  await tracer(prisma, {
    institutId,
    auteurId: admin.id,
    action: "ADMIN_RELANCE",
    entite: "Institut",
    entiteId: institutId,
    apres: { canal, motif: motif.slice(0, 40) },
  });
  revalidatePath("/admin");
}

// ─── Tarifs mensuels des offres Kalaas (FCFA) ───

export async function enregistrerTarifs(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const admin = await exigerSuperAdmin();
  const offres = ["ESSENTIEL", "PRO", "PREMIUM", "CAMPUS"] as const;
  const montants: Record<string, number> = {};
  for (const o of offres) {
    const n = Number(String(formData.get(o) ?? "0").replace(/\s/g, ""));
    if (!Number.isInteger(n) || n < 0 || n > 100_000_000) {
      return { erreur: "Montant invalide : un nombre entier de FCFA, sans virgule." };
    }
    montants[o] = n;
  }
  await prisma.$transaction(async (tx) => {
    for (const o of offres) {
      await tx.tarifOffre.upsert({ where: { offre: o }, create: { offre: o, montantMensuel: montants[o] }, update: { montantMensuel: montants[o] } });
    }
    // Réglage de la plateforme : pas rattaché à un établissement
    await tx.journalAudit.create({
      data: { auteurId: admin.id, action: "ADMIN_TARIFS_MODIFIES", entite: "TarifOffre", entiteId: "tous", apres: montants },
    });
  });
  revalidatePath("/admin");
  return { erreur: null };
}
