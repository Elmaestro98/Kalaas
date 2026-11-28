"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { dateDuJour } from "@/lib/echeancier";
import { flash } from "@/lib/flash";
import { lireDate, jourDeDate } from "@/lib/presences";
import { exigerRole } from "@/lib/tenant";

export type EtatCorrectionPointage = { erreur: string | null; succes: string | null };

const schemaCorrection = z.object({
  creneauId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  motif: z.string().trim().min(5, "Indiquez un motif d'au moins 5 caractères.").max(200),
});

const schemaAnnulation = z.object({
  pointageId: z.string().min(1),
  motif: z.string().trim().min(5, "Indiquez un motif d'au moins 5 caractères.").max(200),
});

function moisDe(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function finPrevue(date: Date, minutes: number) {
  const fin = new Date(date);
  fin.setUTCHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return fin;
}

export async function corrigerPointage(
  _etat: EtatCorrectionPointage,
  formData: FormData,
): Promise<EtatCorrectionPointage> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const resultat = schemaCorrection.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0]?.message ?? "Vérifiez les informations saisies.", succes: null };
  }

  const date = lireDate(resultat.data.date);
  if (!date || date > dateDuJour()) {
    return { erreur: "La date du pointage doit être aujourd'hui ou antérieure.", succes: null };
  }

  const creneau = await db.creneau.findFirst({
    where: { id: resultat.data.creneauId, enseignantId: { not: null } },
    include: { session: { select: { id: true, dateDebut: true, dateFin: true } } },
  });
  if (
    !creneau ||
    !creneau.enseignantId ||
    date < creneau.session.dateDebut ||
    date > creneau.session.dateFin ||
    jourDeDate(date) !== creneau.jour
  ) {
    return { erreur: "Ce créneau n'est pas prévu à cette date.", succes: null };
  }
  if (new Date() < finPrevue(date, creneau.heureFin)) {
    return { erreur: "Un cours ne peut être régularisé qu'après son heure de fin.", succes: null };
  }
  const enseignantId = creneau.enseignantId;
  const minutes = creneau.heureFin - creneau.heureDebut;
  if (minutes <= 0) {
    return { erreur: "Les horaires de ce cours sont invalides.", succes: null };
  }
  if (await db.vacation.findFirst({ where: { enseignantId, mois: moisDe(date) } })) {
    return { erreur: "Le bulletin du mois est déjà validé. Annulez-le avant de corriger les pointages.", succes: null };
  }

  const existant = await db.pointageEnseignant.findFirst({
    where: { creneauId: creneau.id, date },
  });
  if (existant && !existant.annuleLe) {
    return { erreur: "Ce cours possède déjà un pointage actif.", succes: null };
  }

  await db.$transaction(async (tx) => {
    const pointage = await tx.pointageEnseignant.upsert({
      where: { creneauId_date: { creneauId: creneau.id, date } },
      create: {
        institutId: institut.id,
        sessionId: creneau.session.id,
        creneauId: creneau.id,
        enseignantId,
        date,
        matiere: creneau.matiere,
        minutes,
        origine: "ADMINISTRATION",
        pointeParId: membre.id,
        motifCorrection: resultat.data.motif,
      },
      update: {
        sessionId: creneau.session.id,
        enseignantId,
        matiere: creneau.matiere,
        minutes,
        origine: "ADMINISTRATION",
        pointeLe: new Date(),
        pointeParId: membre.id,
        motifCorrection: resultat.data.motif,
        annuleLe: null,
        annuleParId: null,
        motifAnnulation: null,
      },
    });

    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "POINTAGE_ENSEIGNANT_REGULARISE",
        entite: "PointageEnseignant",
        entiteId: pointage.id,
        avant: existant
          ? { annuleLe: existant.annuleLe?.toISOString() ?? null, motifAnnulation: existant.motifAnnulation }
          : undefined,
        apres: {
          enseignantId,
          creneauId: creneau.id,
          date: resultat.data.date,
          minutes,
          motif: resultat.data.motif,
        },
      },
    });
  });

  await flash("Pointage régularisé et ajouté aux heures du professeur.");
  revaliderPointages();
  return { erreur: null, succes: "Pointage régularisé." };
}

export async function annulerPointage(
  _etat: EtatCorrectionPointage,
  formData: FormData,
): Promise<EtatCorrectionPointage> {
  const { institut, membre, db } = await exigerRole("DIRECTEUR");
  const resultat = schemaAnnulation.safeParse(Object.fromEntries(formData));
  if (!resultat.success) {
    return { erreur: resultat.error.issues[0]?.message ?? "Vérifiez les informations saisies.", succes: null };
  }

  const pointage = await db.pointageEnseignant.findFirst({
    where: { id: resultat.data.pointageId, annuleLe: null },
  });
  if (!pointage) {
    return { erreur: "Pointage introuvable ou déjà annulé.", succes: null };
  }
  if (pointage.origine === "APPEL_HISTORIQUE") {
    return { erreur: "Les heures reprises d'anciens appels sont conservées dans l'historique.", succes: null };
  }
  if (await db.vacation.findFirst({ where: { enseignantId: pointage.enseignantId, mois: moisDe(pointage.date) } })) {
    return { erreur: "Le bulletin du mois est déjà validé. Annulez-le avant de corriger les pointages.", succes: null };
  }

  const annuleLe = new Date();
  const resultatAnnulation = await db.$transaction(async (tx) => {
    const maj = await tx.pointageEnseignant.updateMany({
      where: { id: pointage.id, annuleLe: null },
      data: {
        annuleLe,
        annuleParId: membre.id,
        motifAnnulation: resultat.data.motif,
      },
    });
    if (maj.count === 0) return 0;
    await tx.journalAudit.create({
      data: {
        institutId: institut.id,
        auteurId: membre.utilisateurId,
        action: "POINTAGE_ENSEIGNANT_ANNULE",
        entite: "PointageEnseignant",
        entiteId: pointage.id,
        avant: { minutes: pointage.minutes, origine: pointage.origine },
        apres: { annuleLe: annuleLe.toISOString(), motif: resultat.data.motif },
      },
    });
    return maj.count;
  });
  if (resultatAnnulation === 0) {
    return { erreur: "Ce pointage a déjà été annulé.", succes: null };
  }

  await flash("Pointage annulé. Il ne sera pas pris en compte dans la paie.");
  revaliderPointages();
  return { erreur: null, succes: "Pointage annulé." };
}

function revaliderPointages() {
  revalidatePath("/teachers/hours");
  revalidatePath("/payroll");
  revalidatePath("/dashboard");
  revalidatePath("/attendance");
}
