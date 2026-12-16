"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { PROJETS } from "@/lib/roles";
import { tracer } from "@/lib/audit";
import type { EtatAction } from "@/lib/etat-action";

// ─── Module Projets : direction (et Directeur général) + chargé(e) de projets ───

export type EtatProjet = { erreur: string | null; champs?: Record<string, string> };

const montant = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s/g, ""))
  .refine((v) => v === "" || /^\d{1,12}$/.test(v), "Montant invalide : un nombre entier de FCFA.")
  .transform((v) => (v === "" ? 0 : Number(v)));

const date = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : new Date(`${v}T00:00:00.000Z`)))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), "Date invalide.");

const schemaProjet = z
  .object({
    titre: z.string().trim().min(3, "Donnez un titre d'au moins 3 caractères.").max(150),
    objectif: z.string().trim().max(2000).optional().default(""),
    responsableId: z.string().trim().optional().default(""),
    debut: date,
    fin: date,
    statut: z.enum(["A_LANCER", "EN_COURS", "EN_PAUSE", "TERMINE"]),
    avancement: z.coerce.number().int().min(0, "Avancement entre 0 et 100 %.").max(100, "Avancement entre 0 et 100 %."),
    budgetPrevu: montant,
    budgetDepense: montant,
  })
  .refine((p) => !p.debut || !p.fin || p.fin >= p.debut, { message: "La date de fin doit suivre la date de début.", path: ["fin"] });

// Le responsable doit être un membre actif de l'établissement
async function responsableValide(db: Awaited<ReturnType<typeof exigerRole>>["db"], id: string) {
  if (!id) return null;
  const m = await db.membre.findFirst({ where: { id, actif: true }, select: { id: true } });
  return m?.id ?? null;
}

export async function enregistrerProjet(_etat: EtatProjet, formData: FormData): Promise<EtatProjet> {
  const { institut, membre, db } = await exigerRole(...PROJETS);
  const champs = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const resultat = schemaProjet.safeParse(champs);
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0].message, champs };
  }
  const { titre, objectif, responsableId, debut, fin, statut, budgetPrevu, budgetDepense } = resultat.data;
  // Un projet terminé est à 100 %
  const avancement = statut === "TERMINE" ? 100 : resultat.data.avancement;
  const data = {
    titre,
    objectif: objectif || null,
    responsableId: await responsableValide(db, responsableId),
    debut,
    fin,
    statut,
    avancement,
    budgetPrevu,
    budgetDepense,
  };

  const id = String(formData.get("id") ?? "");
  let projetId: string;
  if (id) {
    const existant = await db.projet.findFirst({ where: { id } });
    if (!existant) return { erreur: "Projet introuvable.", champs };
    await db.projet.update({ where: { id }, data });
    projetId = id;
    await tracer(db, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "PROJET_MODIFIE",
      entite: "Projet",
      entiteId: id,
      avant: { titre: existant.titre, statut: existant.statut, avancement: existant.avancement },
      apres: { titre, statut, avancement },
    });
    await flash("Projet enregistré.");
  } else {
    const cree = await db.projet.create({ data: { ...data, institutId: institut.id, creeParId: membre.id } });
    projetId = cree.id;
    await tracer(db, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "PROJET_CREE",
      entite: "Projet",
      entiteId: cree.id,
      apres: { titre, statut },
    });
    await flash("Projet créé.");
  }
  revalidatePath("/projects");
  redirect(`/projects/${projetId}`);
}

export async function supprimerProjet(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole(...PROJETS);
  const projet = await db.projet.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!projet) return { erreur: "Projet introuvable." };
  await db.$transaction(async (tx) => {
    await tx.tacheProjet.deleteMany({ where: { projetId: projet.id } });
    await tx.projet.delete({ where: { id: projet.id } });
    await tracer(tx, {
      institutId: institut.id,
      auteurId: membre.utilisateurId,
      action: "PROJET_SUPPRIME",
      entite: "Projet",
      entiteId: projet.id,
      avant: { titre: projet.titre, statut: projet.statut, budgetPrevu: projet.budgetPrevu },
    });
  });
  await flash(`Projet « ${projet.titre} » supprimé.`);
  revalidatePath("/projects");
  redirect("/projects");
}

// ─── Tâches ───

const schemaTache = z.object({
  projetId: z.string().min(1),
  intitule: z.string().trim().min(2, "Décrivez la tâche.").max(200),
  responsableId: z.string().trim().optional().default(""),
  echeance: date,
});

export async function ajouterTache(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, db } = await exigerRole(...PROJETS);
  const resultat = schemaTache.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const { projetId, intitule, responsableId, echeance } = resultat.data;
  const projet = await db.projet.findFirst({ where: { id: projetId }, select: { id: true } });
  if (!projet) return { erreur: "Projet introuvable." };
  await db.tacheProjet.create({
    data: { institutId: institut.id, projetId, intitule, echeance, responsableId: await responsableValide(db, responsableId) },
  });
  revalidatePath(`/projects/${projetId}`);
  revalidatePath("/projects");
  return { erreur: null };
}

// Coche / décoche une tâche
export async function basculerTache(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...PROJETS);
  const tache = await db.tacheProjet.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!tache) return;
  await db.tacheProjet.update({ where: { id: tache.id }, data: { faite: !tache.faite } });
  revalidatePath(`/projects/${tache.projetId}`);
  revalidatePath("/projects");
}

export async function supprimerTache(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...PROJETS);
  const tache = await db.tacheProjet.findFirst({ where: { id: String(formData.get("id") ?? "") } });
  if (!tache) return;
  await db.tacheProjet.delete({ where: { id: tache.id } });
  revalidatePath(`/projects/${tache.projetId}`);
  revalidatePath("/projects");
}
