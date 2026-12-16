"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { exigerRole } from "@/lib/tenant";
import { SECRETARIAT } from "@/lib/roles";
import { SENS_COURRIER } from "@/lib/secretariat";
import type { EtatAction } from "@/lib/etat-action";

// ─── Registre du courrier : direction et assistant(e) de direction ───

const schemaCourrier = z.object({
  sens: z.enum(["ARRIVEE", "DEPART"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez la date."),
  correspondant: z.string().trim().min(2, "Indiquez l'expéditeur ou le destinataire.").max(150),
  objet: z.string().trim().min(2, "Indiquez l'objet du courrier.").max(250),
  transmisAId: z.string().trim().optional().default(""),
  note: z.string().trim().max(500).optional().default(""),
});

export async function enregistrerCourrier(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { institut, membre, db } = await exigerRole(...SECRETARIAT);
  const resultat = schemaCourrier.safeParse(Object.fromEntries(formData));
  if (!resultat.success) return { erreur: resultat.error.issues[0].message };
  const d = resultat.data;
  const date = new Date(`${d.date}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return { erreur: "Date invalide." };

  // La personne à qui le courrier est transmis doit être un membre actif de l'établissement
  const transmisAId = d.transmisAId
    ? ((await db.membre.findFirst({ where: { id: d.transmisAId, actif: true }, select: { id: true } }))?.id ?? null)
    : null;

  const annee = date.getUTCFullYear();
  let numero = "";
  await db.$transaction(async (tx) => {
    // Numéro d'ordre : un compteur par sens et par année (ARR-2026-0001, DEP-2026-0001…)
    const compteur = await tx.compteurCourrier.upsert({
      where: { institutId_sens_annee: { institutId: institut.id, sens: d.sens, annee } },
      create: { institutId: institut.id, sens: d.sens, annee, dernier: 1 },
      update: { dernier: { increment: 1 } },
    });
    numero = `${SENS_COURRIER[d.sens].prefixe}-${annee}-${String(compteur.dernier).padStart(4, "0")}`;
    await tx.courrier.create({
      data: {
        institutId: institut.id,
        sens: d.sens,
        numero,
        date,
        correspondant: d.correspondant,
        objet: d.objet,
        transmisAId,
        note: d.note || null,
        creeParId: membre.id,
      },
    });
  });
  await flash(`Courrier enregistré sous le numéro ${numero}.`);
  revalidatePath("/mail");
  revalidatePath("/dashboard");
  return { erreur: null };
}

export async function changerStatutCourrier(formData: FormData): Promise<void> {
  const { db } = await exigerRole(...SECRETARIAT);
  const statut = z.enum(["A_TRAITER", "TRAITE", "ARCHIVE"]).safeParse(formData.get("statut"));
  if (!statut.success) return;
  const courrier = await db.courrier.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true } });
  if (!courrier) return;
  await db.courrier.update({ where: { id: courrier.id }, data: { statut: statut.data } });
  revalidatePath("/mail");
  revalidatePath("/dashboard");
}

export async function supprimerCourrier(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const { db } = await exigerRole(...SECRETARIAT);
  const courrier = await db.courrier.findFirst({ where: { id: String(formData.get("id") ?? "") }, select: { id: true, numero: true } });
  if (!courrier) return { erreur: "Courrier introuvable." };
  await db.courrier.delete({ where: { id: courrier.id } });
  await flash(`Courrier ${courrier.numero} supprimé.`);
  revalidatePath("/mail");
  return { erreur: null };
}
