"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { PEDAGOGIE } from "@/lib/roles";
import type { EtatAction } from "@/lib/etat-action";

// ─── Suivi pédagogique : direction et conseiller pédagogique ───

const schemaSuivi = z.object({
  apprenantId: z.string().min(1),
  type: z.enum(["ABSENCES", "RESULTATS", "COMPORTEMENT", "AUTRE"]),
  note: z.string().trim().min(3, "Décrivez l'action menée (ex. parent prévenu par téléphone).").max(500),
});

export async function ajouterSuivi(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole(...PEDAGOGIE);
  const resultat = schemaSuivi.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const d = resultat.data;
  const apprenant = await db.apprenant.findFirst({ where: { id: d.apprenantId }, select: { id: true } });
  if (!apprenant) return { erreur: "Apprenant introuvable." };
  await db.suiviPedagogique.create({
    data: { institutId: institut.id, apprenantId: apprenant.id, type: d.type, note: d.note, creeParId: membre.id },
  });
  revalidatePath("/pedagogy/absences");
  revalidatePath(`/students/${apprenant.id}`);
  return { erreur: null };
}

const schemaVisite = z.object({
  enseignantId: z.string().min(1, "Choisissez le professeur."),
  sessionId: z.string().optional().default(""),
  matiereId: z.string().optional().default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date de la visite."),
  appreciation: z.enum(["TRES_SATISFAISANT", "SATISFAISANT", "A_AMELIORER", "INSUFFISANT"], "Choisissez une appréciation."),
  pointsForts: z.string().trim().max(2000).optional().default(""),
  axesAmelioration: z.string().trim().max(2000).optional().default(""),
});

export async function enregistrerVisite(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole(...PEDAGOGIE);
  const resultat = schemaVisite.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const d = resultat.data;

  // Professeur, session et matière doivent appartenir à l'établissement
  const [enseignant, session, matiere] = await Promise.all([
    db.enseignant.findFirst({ where: { id: d.enseignantId }, select: { id: true } }),
    d.sessionId ? db.session.findFirst({ where: { id: d.sessionId }, select: { id: true } }) : null,
    d.matiereId ? db.matiere.findFirst({ where: { id: d.matiereId }, select: { id: true } }) : null,
  ]);
  if (!enseignant) return { erreur: "Professeur introuvable." };

  await db.visiteClasse.create({
    data: {
      institutId: institut.id,
      enseignantId: enseignant.id,
      sessionId: session?.id ?? null,
      matiereId: matiere?.id ?? null,
      date: new Date(`${d.date}T00:00:00.000Z`),
      appreciation: d.appreciation,
      pointsForts: d.pointsForts || null,
      axesAmelioration: d.axesAmelioration || null,
      realiseeParId: membre.id,
    },
  });
  await flash("Compte rendu de visite enregistré.");
  revalidatePath("/pedagogy/visits");
  return { erreur: null };
}

export async function supprimerVisite(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { db } = await exigerRole(...PEDAGOGIE);
  const visite = await db.visiteClasse.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true } });
  if (!visite) return { erreur: "Visite introuvable." };
  await db.visiteClasse.delete({ where: { id: visite.id } });
  await flash("Compte rendu supprimé.");
  revalidatePath("/pedagogy/visits");
  return { erreur: null };
}
