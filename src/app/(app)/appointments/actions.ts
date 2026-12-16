"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { SECRETARIAT } from "@/lib/roles";
import { normaliserTelephone } from "@/lib/telephone";
import type { EtatAction } from "@/lib/etat-action";

// ─── Agenda de rendez-vous : direction et assistant(e) de direction ───
// Heures saisies en heure de Dakar (GMT, sans décalage) : stockées telles quelles en UTC.

const schemaRendezVous = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date."),
  heure: z.string().regex(/^\d{2}:\d{2}$/, "Choisissez l'heure."),
  dureeMinutes: z.coerce.number().int().min(5).max(480),
  type: z.enum(["PARENT", "CANDIDAT", "ETUDIANT", "PARTENAIRE", "FOURNISSEUR", "AUTRE"]),
  personne: z.string().trim().min(2, "Indiquez la personne reçue.").max(120),
  telephone: z.string().trim().max(30).optional().default(""),
  objet: z.string().trim().min(2, "Indiquez l'objet du rendez-vous.").max(200),
  recuParId: z.string().trim().optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export async function creerRendezVous(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole(...SECRETARIAT);
  const resultat = schemaRendezVous.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const d = resultat.data;

  const debut = new Date(`${d.date}T${d.heure}:00.000Z`);
  if (Number.isNaN(debut.getTime())) return { erreur: "Date ou heure invalide." };

  // Téléphone facultatif ; s'il est saisi, il doit être valide (pour le rappel WhatsApp)
  let telephone: string | null = null;
  if (d.telephone) {
    telephone = normaliserTelephone(d.telephone);
    if (!telephone) return { erreur: "Numéro de téléphone invalide (ex. 77 123 45 67)." };
  }
  // La personne qui reçoit doit être un membre actif de l'établissement
  const recuParId = d.recuParId
    ? ((await db.membre.findFirst({ where: { id: d.recuParId, actif: true }, select: { id: true } }))?.id ?? null)
    : null;

  await db.rendezVous.create({
    data: {
      institutId: institut.id,
      debut,
      dureeMinutes: d.dureeMinutes,
      type: d.type,
      personne: d.personne,
      telephone,
      objet: d.objet,
      recuParId,
      note: d.note || null,
      creeParId: membre.id,
    },
  });
  await flash("Rendez-vous ajouté.");
  revalidatePath("/appointments");
  revalidatePath("/dashboard");
  return { erreur: null };
}

export async function changerStatutRendezVous(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...SECRETARIAT);
  const statut = z.enum(["PREVU", "HONORE", "ANNULE", "REPORTE"]).safeParse(formData.get("statut"));
  if (!statut.success) return;
  const rdv = await db.rendezVous.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true } });
  if (!rdv) return;
  await db.rendezVous.update({ where: { id: rdv.id }, data: { statut: statut.data } });
  revalidatePath("/appointments");
  revalidatePath("/dashboard");
}

export async function supprimerRendezVous(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { db } = await exigerRole(...SECRETARIAT);
  const rdv = await db.rendezVous.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true } });
  if (!rdv) return { erreur: "Rendez-vous introuvable." };
  await db.rendezVous.delete({ where: { id: rdv.id } });
  await flash("Rendez-vous supprimé.");
  revalidatePath("/appointments");
  revalidatePath("/dashboard");
  return { erreur: null };
}
