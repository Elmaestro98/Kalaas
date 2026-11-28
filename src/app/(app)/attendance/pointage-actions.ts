"use server";

import { revalidatePath } from "next/cache";
import { dateDuJour } from "@/lib/echeancier";
import { flash } from "@/lib/flash";
import { jourDeDate, lireDate } from "@/lib/presences";
import { getContexte } from "@/lib/tenant";

export type EtatPointage = { erreur: string | null; succes: string | null };

export async function confirmerCoursAssure(_etat: EtatPointage, formData: FormData): Promise<EtatPointage> {
  const { institut, membre, db } = await getContexte();
  if (membre.role !== "FORMATEUR") {
    return { erreur: "Seul le professeur peut confirmer son cours depuis cet espace.", succes: null };
  }

  const creneauId = String(formData.get("creneauId") ?? "");
  const dateDemandee = lireDate(String(formData.get("date") ?? ""));
  const date = dateDuJour();
  if (!dateDemandee || dateDemandee.getTime() !== date.getTime()) {
    return { erreur: "Le pointage ne peut être confirmé que pour le cours du jour.", succes: null };
  }
  const fiche = await db.enseignant.findFirst({ where: { membreId: membre.id, actif: true } });
  const creneau = await db.creneau.findFirst({
    where: { id: creneauId },
    include: { session: { select: { id: true, dateDebut: true, dateFin: true } } },
  });
  if (!fiche || !creneau || creneau.enseignantId !== fiche.id) {
    return { erreur: "Ce cours n'est pas associé à votre fiche professeur.", succes: null };
  }

  if (
    date < creneau.session.dateDebut ||
    date > creneau.session.dateFin ||
    jourDeDate(date) !== creneau.jour
  ) {
    return { erreur: "Ce créneau n'est pas prévu aujourd'hui.", succes: null };
  }

  const finPrevue = new Date(date);
  finPrevue.setUTCHours(Math.floor(creneau.heureFin / 60), creneau.heureFin % 60, 0, 0);
  if (new Date() < finPrevue) {
    return { erreur: "Vous pourrez confirmer le cours après son heure de fin prévue.", succes: null };
  }
  if (creneau.heureFin <= creneau.heureDebut) {
    return { erreur: "Les horaires de ce cours sont invalides. Contactez la direction.", succes: null };
  }

  const mois = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  if (await db.vacation.findFirst({ where: { enseignantId: fiche.id, mois } })) {
    return { erreur: "Le bulletin de ce mois est déjà validé. Contactez la direction.", succes: null };
  }

  const cree = await db.pointageEnseignant.createMany({
    data: [{
      institutId: institut.id,
      sessionId: creneau.session.id,
      creneauId: creneau.id,
      enseignantId: fiche.id,
      date,
      matiere: creneau.matiere,
      minutes: creneau.heureFin - creneau.heureDebut,
      origine: "PROFESSEUR",
      pointeParId: membre.id,
    }],
    skipDuplicates: true,
  });
  if (cree.count === 0) {
    const existant = await db.pointageEnseignant.findFirst({
      where: { creneauId: creneau.id, date },
    });
    return {
      erreur: existant?.annuleLe
        ? "Ce pointage a été annulé par la direction. Contactez-la pour le régulariser."
        : "Ce cours a déjà été pointé.",
      succes: null,
    };
  }

  await flash("Cours confirmé. Sa durée prévue sera prise en compte dans les heures.");
  revalidatePath("/dashboard");
  revalidatePath("/attendance");
  revalidatePath("/teachers/hours");
  revalidatePath("/payroll");
  return { erreur: null, succes: "Cours confirmé." };
}
